import { Fragment, useEffect, useMemo, useCallback, useState, useRef } from 'react'
import { HideForGuest } from '../../components/shared/HideForGuest'
import { useTranslation } from 'react-i18next'
import { toast } from '../../utils/toast'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useForm, useFieldArray, Controller, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ValidationResultModal } from './ValidationResultModal'
import { ScheduleTrainingModal } from './ScheduleTrainingModal'
import { SaveAsTemplateModal } from './SaveAsTemplateModal'
import { TemplatePickerModal } from './TemplatePickerModal'
import { trainingTemplatesApi } from '../../api/trainingTemplates.api'
import { insertTemplateParts, templateToFormParts } from './trainingTemplateUtils'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  DragOverlay,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle,
  FileDown,
  ShieldCheck,
  CalendarPlus,
  ChevronDown,
  User,
  Pencil,
  SquarePen,
  X,
  Clock,
  Eye,
  Wand2,
  Copy,
  HelpCircle,
  Sparkles,
  PlayCircle,
  LayoutTemplate,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Card, CardContent } from '../../components/ui/Card'
import { LoadingSpinner } from '../../components/shared/LoadingSpinner'
import { Modal } from '../../components/shared/Modal'
import { PdfOptionsModal } from '../../components/shared/PdfOptionsModal'
import type { PdfOptions } from '../../components/shared/PdfOptionsModal'
import { SafeDeleteModal } from '../../components/shared/SafeDeleteModal'
import { VideosSection } from '../../components/shared/VideosSection'
import { SkillColorStripes } from '../../components/shared/SkillColorStripes'
import { trainingsApi } from '../../api/trainings.api'
import { activitiesApi } from '../../api/activities.api'
import { tagsApi, teamsApi, ageGroupsApi, aiApi, playerSkillsApi } from '../../api/index'
import { useAuthStore } from '../../store/authStore'
import { useConfirm } from '../../store/confirmStore'
import { isForeignItem } from '../../utils/foreignItem'
import { useAiDraftStore } from '../../store/aiDraftStore'
import { useActivitySelectionStore } from '../../store/activitySelectionStore'
import { useLiveTrainingStore } from '../../store/liveTrainingStore'
import { primeAudio } from '../../utils/sound'
import { AiGroupActivityModal } from './AiGroupActivityModal'
import DrawingComponent, {
  type DrawingSaveData,
} from '../../components/ui/drawing/DrawingComponent'
import type {
  TrainingDto,
  TrainingPartDto,
  TrainingGroupDto,
  ActivityDto,
  ActivityMediaDto,
  TagDto,
  SkillDto,
  SimilarTrainingDto,
  SkillCatalogEntryDto,
} from '../../types/domain.types'
import { ActivityDetailModal } from '../activities/ActivityDetailModal'
import { ActivityEditModal } from '../activities/ActivityEditModal'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { UnsavedChangesDialog } from '../../components/shared/UnsavedChangesDialog'
import { skillPalette } from '../../utils/skillColors'
import { TagMultiPicker } from '../../components/shared/TagMultiPicker'
import { SimilarityBanner } from './SimilarityBanner'
import { SimilaritySaveModal } from './SimilaritySaveModal'
import { TrainingCompareModal } from './TrainingCompareModal'
import { TrainingDetailModal } from './TrainingDetailModal'
import { TrainingHelpModal } from './TrainingHelpModal'

function getImageSrc(media: ActivityMediaDto): string | null {
  if (media.preview) {
    if (media.preview.startsWith('<?xml') || media.preview.startsWith('<svg')) {
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(media.preview)
    }
    // Never use raw JSON drawing state (Konva stage) as an <img src>.
    if (!media.preview.startsWith('{')) return media.preview
  }
  if (media.data?.startsWith('data:image')) return media.data
  return null
}

// ── Drawing modal (full-screen) ───────────────────────────────────────────────

function DrawingModal({
  onSave,
  onClose,
}: {
  onSave: (data: DrawingSaveData) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dirtyRef = useRef(false)
  const [confirmClose, setConfirmClose] = useState(false)

  const attemptClose = useCallback(() => {
    if (dirtyRef.current) setConfirmClose(true)
    else onClose()
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') attemptClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [attemptClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
        <h2 className="text-base font-semibold text-gray-900">
          {t('trainings.formDrawActivityTitle')}
        </h2>
        <button
          type="button"
          onClick={attemptClose}
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-auto p-2">
        <DrawingComponent
          onSave={onSave}
          onDirtyChange={(dirty) => {
            dirtyRef.current = dirty
          }}
        />
      </div>
      <UnsavedChangesDialog
        isOpen={confirmClose}
        onConfirm={() => {
          setConfirmClose(false)
          onClose()
        }}
        onCancel={() => setConfirmClose(false)}
      />
    </div>,
    document.body
  )
}

// ── Activity name modal (after drawing) ──────────────────────────────────────

function ActivityNameModal({
  activities,
  drawingData,
  queryClient,
  newActivityDefaults,
  onCreated,
  onClose,
}: {
  activities: ActivityDto[]
  drawingData: DrawingSaveData
  queryClient: ReturnType<typeof useQueryClient>
  newActivityDefaults?: { personsMax?: number; durationMax?: number }
  onCreated: (activityId: number, name: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState(false)
  const trimmed = name.trim()
  const matchingActivity =
    !created && trimmed.length > 0
      ? activities.find((a) => a.name.toLowerCase() === trimmed.toLowerCase())
      : undefined
  const duplicate = !!matchingActivity

  const handleCreate = async () => {
    if (!trimmed || duplicate) return
    setSaving(true)
    setError(null)
    try {
      const newActivity = await activitiesApi.create({
        name: trimmed,
        personsMax: newActivityDefaults?.personsMax,
        durationMax: newActivityDefaults?.durationMax,
      })
      await activitiesApi.addImage(newActivity.id, {
        name: 'kresba.svg',
        data: drawingData.stateJson,
        preview: drawingData.svgString,
        isThumbnail: true,
      })
      setCreated(true)
      // Make the new activity usable in this training immediately (see ActivityPicker).
      queryClient.setQueryData<ActivityDto[]>(['activities'], (old) =>
        old && !old.some((a) => a.id === newActivity.id) ? [...old, newActivity] : old
      )
      onCreated(newActivity.id, trimmed)
      await queryClient.refetchQueries({ queryKey: ['activities'] })
    } catch (err) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        t('trainings.activityCreateFailed')
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={true} onClose={onClose} title={t('trainings.activityNameModal')} maxWidth="sm">
      <div className="space-y-3">
        <Input
          label={t('trainings.activityNameLabel')}
          placeholder={t('trainings.activityNamePlaceholder')}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleCreate()
            }
          }}
          error={
            duplicate
              ? t('trainings.activityExists', {
                  name: matchingActivity!.name,
                  id: matchingActivity!.id,
                })
              : undefined
          }
          autoFocus
        />
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onClose} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button size="sm" onClick={handleCreate} disabled={!trimmed || duplicate} loading={saving}>
          {t('trainings.activityCreateBtn')}
        </Button>
      </div>
    </Modal>
  )
}

// ── Schema ────────────────────────────────────────────────────────────────────

const groupSchema = z.object({
  id: z.number(),
  activityId: z.number().nullable().optional(),
})

function makeSchema(maxDuration = 120, maxPartDuration = 40) {
  const partSchema = z.object({
    id: z.number(),
    name: z.string().min(1, 'trainings.formPartNameRequired'),
    description: z.string().optional(),
    duration: z.coerce
      .number({ error: 'validation.numberRequired' })
      .min(1, 'trainings.formMinDuration')
      .max(maxPartDuration, `Max. ${maxPartDuration} min`),
    order: z.number(),
    trainingGroups: z.array(groupSchema).default([]),
  })
  return z.object({
    name: z.string().min(1, 'trainings.formTrainingNameRequired'),
    duration: z.coerce
      .number({ error: 'validation.numberRequired' })
      .min(0)
      .max(maxDuration)
      .optional()
      .or(z.literal('')),
    trainingGoalSkill1Id: z.number().nullable().optional(),
    trainingGoalSkill2Id: z.number().nullable().optional(),
    trainingGoalSkill3Id: z.number().nullable().optional(),
    noSpecificGoal: z.boolean().optional(),
    trainingTagIds: z.array(z.number()).default([]),
    trainingParts: z.array(partSchema),
    personsMin: z.coerce.number().min(1).max(100).optional().or(z.literal('')),
    personsMax: z.coerce.number().min(1).max(100).optional().or(z.literal('')),
    environment: z.number().min(0).max(2),
    trainingAgeGroupIds: z.array(z.number()),
    isIndividual: z.boolean().optional(),
  })
}

type FormData = z.infer<ReturnType<typeof makeSchema>>

// ── Activity picker ───────────────────────────────────────────────────────────

function ActivityPicker({
  value,
  onChange,
  activities,
  newActivityDefaults,
  className = '',
}: {
  value: number | null | undefined
  onChange: (id: number | null) => void
  activities: ActivityDto[]
  newActivityDefaults?: { personsMax?: number; durationMax?: number }
  className?: string
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      activitiesApi.create({
        name,
        personsMax: newActivityDefaults?.personsMax,
        durationMax: newActivityDefaults?.durationMax,
      }),
    onSuccess: (newActivity) => {
      // Make the new activity usable in this training immediately — don't wait on the
      // network refetch, which may not land before the user picks/saves.
      queryClient.setQueryData<ActivityDto[]>(['activities'], (old) =>
        old && !old.some((a) => a.id === newActivity.id) ? [...old, newActivity] : old
      )
      onChange(newActivity.id)
      setOpen(false)
      void queryClient.refetchQueries({ queryKey: ['activities'] })
    },
  })

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const selected = activities.find((a) => a.id === value)
  const filtered = activities
    .filter((a) => a.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'cs'))
  const trimmed = search.trim()
  const canCreate =
    trimmed.length > 0 && !activities.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())

  return (
    <div ref={ref} className={`relative min-w-0 flex-1 ${className}`}>
      <button
        type="button"
        onClick={() => {
          setOpen(!open)
          setSearch('')
        }}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm hover:border-sky-300 focus:border-sky-400 focus:outline-none"
      >
        <span className={`truncate ${selected ? 'text-gray-900' : 'text-gray-400'}`}>
          {selected?.name ?? t('trainings.formNoActivity')}
        </span>
        <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-[220px] rounded-lg border border-gray-200 bg-white shadow-lg">
          <div className="border-b border-gray-100 p-2">
            <input
              autoFocus
              type="text"
              placeholder={t('trainings.formSearchActivity')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded border border-gray-200 px-2 py-1 text-sm focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
              className="w-full px-3 py-1.5 text-left text-sm text-gray-400 hover:bg-gray-50"
            >
              {t('trainings.formNoActivity')}
            </button>
            {filtered.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  onChange(a.id)
                  setOpen(false)
                }}
                className={`w-full px-3 py-1.5 text-left text-sm hover:bg-sky-50 ${
                  value === a.id ? 'bg-sky-50 font-medium text-sky-700' : 'text-gray-700'
                }`}
              >
                {a.name}
              </button>
            ))}
            {filtered.length === 0 && trimmed && !canCreate && (
              <p className="px-3 py-2 text-sm text-gray-400">
                {t('trainings.formActivityNotFound')}
              </p>
            )}
            {canCreate && (
              <button
                type="button"
                disabled={createMutation.isPending}
                onClick={() => createMutation.mutate(trimmed)}
                className="flex w-full items-center gap-2 border-t border-gray-100 px-3 py-2 text-left text-sm text-sky-600 hover:bg-sky-50 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5 flex-shrink-0" />
                {createMutation.isPending
                  ? t('trainings.formCreatingActivity')
                  : t('trainings.formCreateActivity', { name: trimmed })}
              </button>
            )}
            {createMutation.isError && (
              <p className="px-3 pb-2 text-xs text-red-500">
                {t('trainings.formActivityCreateFailed')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Draggable selected activity (for training form panel) ────────────────

function DraggableSelectedActivity({ activity }: { activity: ActivityDto }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `selected-activity-${activity.id}`,
    data: { type: 'selected-activity', activity },
  })

  return (
    <div
      ref={setNodeRef}
      className={`flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-sm cursor-grab touch-none ${isDragging ? 'opacity-40' : ''}`}
      {...attributes}
      {...listeners}
    >
      <GripVertical className="h-3.5 w-3.5 text-sky-300 flex-shrink-0" />
      <span className="truncate text-sky-800 font-medium">{activity.name}</span>
      {(activity.durationMin || activity.durationMax) && (
        <span className="flex items-center gap-0.5 text-xs text-sky-500 flex-shrink-0">
          <Clock className="h-3 w-3" />
          {activity.durationMin}–{activity.durationMax}′
        </span>
      )}
    </div>
  )
}

// ── Selected activities panel for training form ──────────────────────────

function SelectedActivitiesTrainingPanel() {
  const { t } = useTranslation()
  const { selectedActivities, removeActivity, clearAll } = useActivitySelectionStore()

  if (selectedActivities.length === 0) return null

  return (
    <div className="mb-4 rounded-lg border-2 border-dashed border-sky-200 bg-sky-50/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-sky-700">
          {t('trainings.formSelectedActivities', { count: selectedActivities.length })}
        </p>
        <button
          type="button"
          onClick={clearAll}
          className="text-xs text-red-500 hover:text-red-700"
        >
          {t('trainings.formRemoveAll')}
        </button>
      </div>
      <p className="mb-2 text-xs text-sky-500">{t('trainings.formDragTip')}</p>
      <div className="flex flex-wrap gap-2">
        {selectedActivities.map((activity) => (
          <div key={activity.id} className="flex items-center gap-1">
            <DraggableSelectedActivity activity={activity} />
            <button
              type="button"
              onClick={() => removeActivity(activity.id)}
              className="rounded p-0.5 text-sky-300 hover:text-red-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Sortable part row ─────────────────────────────────────────────────────────

function SortablePartRow({
  id,
  index,
  register,
  errors,
  onRemove,
  control,
  allActivities,
  setValue,
  showImages,
  showAllImages,
  onDrawActivity,
  onViewActivity,
  onEditActivity,
  dropHighlight,
  newActivityDefaults,
}: {
  id: number
  index: number
  register: ReturnType<typeof useForm<FormData>>['register']
  errors: ReturnType<typeof useForm<FormData>>['formState']['errors']
  onRemove: () => void
  control: ReturnType<typeof useForm<FormData>>['control']
  allActivities: ActivityDto[]
  setValue: ReturnType<typeof useForm<FormData>>['setValue']
  showImages: boolean
  showAllImages: boolean
  onDrawActivity: (partIndex: number, groupIndex: number) => void
  onViewActivity: (activityId: number) => void
  onEditActivity: (activityId: number) => void
  dropHighlight?: boolean
  newActivityDefaults?: { personsMax?: number; durationMax?: number }
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })
  const {
    fields: groupFields,
    append: appendGroup,
    remove: removeGroup,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } = useFieldArray({ control, name: `trainingParts.${index}.trainingGroups` as any })
  const groupValues = useWatch({
    control,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    name: `trainingParts.${index}.trainingGroups` as any,
  }) as Array<{ activityId?: number | null }>
  const currentPartName = useWatch({
    control,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    name: `trainingParts.${index}.name` as any,
  }) as string
  const partDuration = useWatch({
    control,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    name: `trainingParts.${index}.duration` as any,
  }) as number | ''
  const watchGoal1 = useWatch({ control, name: 'trainingGoalSkill1Id' }) as
    | number
    | null
    | undefined
  const watchGoal2 = useWatch({ control, name: 'trainingGoalSkill2Id' }) as
    | number
    | null
    | undefined
  const watchGoal3 = useWatch({ control, name: 'trainingGoalSkill3Id' }) as
    | number
    | null
    | undefined
  const watchAgeGroupIds = useWatch({ control, name: 'trainingAgeGroupIds' }) as
    | number[]
    | undefined
  const watchPersonsMin = useWatch({ control, name: 'personsMin' }) as number | '' | undefined
  const watchPersonsMax = useWatch({ control, name: 'personsMax' }) as number | '' | undefined

  const { activeClubId } = useAuthStore()
  const { data: aiStatus } = useQuery({
    queryKey: ['ai-status', activeClubId],
    queryFn: () => aiApi.getStatus(activeClubId),
    enabled: activeClubId != null,
  })
  const aiEnabled = !!aiStatus?.enabled && !!aiStatus?.hasCredential
  const { data: allSkills } = useQuery({
    queryKey: ['skillCatalog'],
    queryFn: playerSkillsApi.getCatalog,
  })
  const { data: allAgeGroups } = useQuery({ queryKey: ['ageGroups'], queryFn: ageGroupsApi.getAll })
  const [aiGroupIndex, setAiGroupIndex] = useState<number | null>(null)

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const hasMultiple = groupFields.length > 1

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border bg-white transition-colors ${dropHighlight ? 'border-sky-400 bg-sky-50 ring-2 ring-sky-200' : 'border-gray-200'}`}
    >
      {/* Part header row */}
      <div className="flex items-start gap-2 p-2">
        <button
          type="button"
          className="mt-2 cursor-grab touch-none text-gray-300 hover:text-gray-500"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 flex-1 gap-2">
          <div className="min-w-0 flex-1">
            <Input
              placeholder={t('trainings.formPartName')}
              error={
                errors.trainingParts?.[index]?.name?.message
                  ? t(errors.trainingParts[index]!.name!.message!)
                  : undefined
              }
              {...register(`trainingParts.${index}.name`)}
            />
          </div>
          <div className="w-20 shrink-0 sm:w-24">
            <Input
              placeholder="min"
              type="number"
              min={1}
              max={120}
              error={
                errors.trainingParts?.[index]?.duration?.message
                  ? t(errors.trainingParts[index]!.duration!.message!)
                  : undefined
              }
              {...register(`trainingParts.${index}.duration`)}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="mt-2 rounded p-1 text-gray-300 hover:bg-red-50 hover:text-red-500"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Groups */}
      <div className="space-y-1.5 border-t border-gray-100 px-3 pb-2 pt-2 ml-2 sm:ml-7">
        {groupFields.map((gField, gIndex) => {
          const activityId = groupValues?.[gIndex]?.activityId
          const activityName =
            activityId != null ? allActivities.find((a) => a.id === activityId)?.name : undefined
          const activitySkills =
            activityId != null
              ? (allActivities.find((a) => a.id === activityId)?.activitySkills ?? [])
                  .filter((s) => s.skillId != null)
                  .map((s) => ({
                    skillId: s.skillId!,
                    skillName: s.skillName ?? '',
                    skillCategoryId: s.skillCategoryId ?? 0,
                  }))
              : []
          const activityImages = (() => {
            if (!showImages || activityId == null) return []
            const activity = allActivities.find((a) => a.id === activityId)
            const allImgs = (activity?.activityMedium ?? [])
              .filter((m) => m.mediaType === 0)
              .map((m) => ({ ...m, src: getImageSrc(m) }))
              .filter((m): m is typeof m & { src: string } => m.src != null)
            if (showAllImages) return allImgs
            const thumb = allImgs.find((m) => m.isThumbnail)
            return thumb ? [thumb] : allImgs.slice(0, 1)
          })()

          return (
            <div key={gField.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {hasMultiple && (
                  <span className="w-5 flex-shrink-0 text-center text-xs font-medium text-gray-400">
                    {String.fromCharCode(65 + gIndex)}
                  </span>
                )}
                <Controller
                  control={control}
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  name={`trainingParts.${index}.trainingGroups.${gIndex}.activityId` as any}
                  render={({ field }) => (
                    <ActivityPicker
                      className={
                        hasMultiple
                          ? 'basis-[calc(100%-1.75rem)] sm:basis-0'
                          : 'basis-full sm:basis-0'
                      }
                      value={field.value as number | null | undefined}
                      onChange={(actId) => {
                        field.onChange(actId)
                        if (!currentPartName?.trim() && actId != null) {
                          const name = allActivities.find((a) => a.id === actId)?.name
                          // eslint-disable-next-line @typescript-eslint/no-explicit-any
                          if (name) setValue(`trainingParts.${index}.name` as any, name)
                        }
                      }}
                      activities={allActivities}
                      newActivityDefaults={newActivityDefaults}
                    />
                  )}
                />
                {activityId != null && (
                  <>
                    <button
                      type="button"
                      title={t('trainings.formViewActivity')}
                      onClick={() => onViewActivity(activityId)}
                      className="flex-shrink-0 rounded p-2 sm:p-1 text-gray-400 hover:bg-sky-50 hover:text-sky-600"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t('trainings.formEditActivity')}
                      onClick={() => onEditActivity(activityId)}
                      className="flex-shrink-0 rounded p-2 sm:p-1 text-gray-400 hover:bg-amber-50 hover:text-amber-600"
                    >
                      <SquarePen className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  title={t('trainings.formDrawActivity')}
                  onClick={() => onDrawActivity(index, gIndex)}
                  className="flex-shrink-0 rounded p-2 sm:p-1 text-gray-400 hover:bg-sky-50 hover:text-sky-600"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {aiEnabled && (
                  <button
                    type="button"
                    title={t('ai.groupPicker.buttonTitle')}
                    onClick={() => setAiGroupIndex(gIndex)}
                    className="flex-shrink-0 rounded p-2 sm:p-1 text-gray-400 hover:bg-violet-50 hover:text-violet-600"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </button>
                )}
                {activityName && (
                  <button
                    type="button"
                    title={t('trainings.formUseAsPartNameTitle', { name: activityName })}
                    onClick={() => setValue(`trainingParts.${index}.name`, activityName)}
                    className="flex-shrink-0 rounded px-2 py-1.5 text-xs sm:px-1.5 sm:py-1 text-gray-400 hover:bg-sky-50 hover:text-sky-600"
                  >
                    {t('trainings.formUseAsPartName')}
                  </button>
                )}
                {hasMultiple && (
                  <button
                    type="button"
                    onClick={() => removeGroup(gIndex)}
                    className="flex-shrink-0 rounded p-2 sm:p-1 text-gray-300 hover:bg-red-50 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {activitySkills.length > 0 && (
                <div className={hasMultiple ? 'ml-5' : ''}>
                  <SkillColorStripes
                    skills={activitySkills}
                    catalog={allSkills}
                    goalSkillIds={[watchGoal1, watchGoal2, watchGoal3].filter(
                      (id): id is number => id != null
                    )}
                  />
                </div>
              )}
              {activityImages.length > 0 && (
                <div className={`flex flex-wrap gap-2 pb-0.5 ${hasMultiple ? 'ml-5' : ''}`}>
                  {activityImages.map((img) => (
                    <img
                      key={img.id}
                      src={img.src}
                      alt={img.name}
                      title={img.name}
                      className="h-28 w-auto max-w-xs rounded border border-gray-200 object-contain bg-white"
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
        <button
          type="button"
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onClick={() => appendGroup({ id: -Date.now(), activityId: null } as any)}
          className="flex items-center gap-1 pt-0.5 text-xs text-sky-500 hover:text-sky-700"
        >
          <Plus className="h-3 w-3" />
          {t('trainings.formAddGroup')}
        </button>
      </div>

      {aiGroupIndex != null && activeClubId != null && (
        <AiGroupActivityModal
          isOpen
          onClose={() => setAiGroupIndex(null)}
          clubId={activeClubId}
          ageGroupNames={(watchAgeGroupIds ?? [])
            .map((agId) => allAgeGroups?.find((ag) => ag.id === agId)?.name)
            .filter((n): n is string => !!n)}
          goalNames={[watchGoal1, watchGoal2, watchGoal3]
            .map((skillId) =>
              skillId != null ? allSkills?.find((s) => s.skillId === skillId)?.skillName : undefined
            )
            .filter((n): n is string => !!n)}
          durationMinutes={partDuration === '' ? undefined : partDuration}
          personsMin={watchPersonsMin === '' ? undefined : watchPersonsMin}
          personsMax={watchPersonsMax === '' ? undefined : watchPersonsMax}
          existingActivityNames={groupValues
            .map((g, i) =>
              i !== aiGroupIndex && g.activityId != null
                ? allActivities.find((a) => a.id === g.activityId)?.name
                : undefined
            )
            .filter((n): n is string => !!n)}
          onUse={(activity) => {
            setValue(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              `trainingParts.${index}.trainingGroups.${aiGroupIndex}.activityId` as any,
              activity.id
            )
            if (!currentPartName?.trim()) setValue(`trainingParts.${index}.name`, activity.name)
          }}
        />
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function TrainingFormPage() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const navigate = useNavigate()
  const { user, isAdmin, isCoach } = useAuthStore()
  const confirm = useConfirm()
  const startLive = useLiveTrainingStore((s) => s.start)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [showPdfOptions, setShowPdfOptions] = useState(false)
  const [showImages, setShowImages] = useState(true)
  const [showAllImages, setShowAllImages] = useState(true)
  const [autoGoals, setAutoGoals] = useState(false)
  const [suggestedGoalIds, setSuggestedGoalIds] = useState<number[]>([])

  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [insertTemplateOpen, setInsertTemplateOpen] = useState(false)
  const location = useLocation()
  const prefillTemplateId = !id
    ? ((location.state as { templateId?: number } | null)?.templateId ?? null)
    : null
  const [validationResult, setValidationResult] = useState<{
    isDraft: boolean
    errors: string[]
    name: string
  } | null>(null)
  const [fillDefaults, setFillDefaults] = useState<Array<{
    label: string
    key: keyof FormData
    value: string | number | number[]
  }> | null>(null)

  // Activity detail modal state
  const [detailActivityId, setDetailActivityId] = useState<number | null>(null)
  const [editActivityId, setEditActivityId] = useState<number | null>(null)

  // Drawing flow state
  const [drawingOpen, setDrawingOpen] = useState(false)
  const [drawingTarget, setDrawingTarget] = useState<{
    partIndex: number
    groupIndex: number
  } | null>(null)
  const [pendingDrawing, setPendingDrawing] = useState<DrawingSaveData | null>(null)

  // Similarity state
  const [similarMatches, setSimilarMatches] = useState<SimilarTrainingDto[]>([])
  const [similarityChecking, setSimilarityChecking] = useState(false)
  const [similarityDismissed, setSimilarityDismissed] = useState(false)
  const [pendingSaveData, setPendingSaveData] = useState<FormData | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  const handleDownloadPdf = async (options: PdfOptions) => {
    if (!id || !existingTraining) return
    setDownloadingPdf(true)
    setShowPdfOptions(false)
    try {
      await trainingsApi.downloadPdf(Number(id), existingTraining.name, options)
    } finally {
      setDownloadingPdf(false)
    }
  }

  const queryClient = useQueryClient()

  const { data: existingTraining, isLoading: loadingTraining } = useQuery({
    queryKey: ['training', id],
    queryFn: () => trainingsApi.getById(Number(id)),
    enabled: isEdit,
  })

  const { data: allTags } = useQuery({ queryKey: ['tags'], queryFn: tagsApi.getAll })
  const { data: allSkills } = useQuery({
    queryKey: ['skillCatalog'],
    queryFn: playerSkillsApi.getCatalog,
  })
  const { data: allAgeGroups } = useQuery({ queryKey: ['ageGroups'], queryFn: ageGroupsApi.getAll })
  const { data: allTrainings } = useQuery({ queryKey: ['trainings'], queryFn: trainingsApi.getAll })
  const { data: allActivities = [] } = useQuery({
    queryKey: ['activities'],
    queryFn: activitiesApi.getAll,
  })
  const { data: sysDefaults } = useQuery({
    queryKey: ['trainingDefaults'],
    queryFn: trainingsApi.getDefaults,
    staleTime: Infinity,
  })

  const { data: defaultTeam } = useQuery({
    queryKey: ['team', user?.defaultTeamId],
    queryFn: () => teamsApi.getById(user!.defaultTeamId!),
    enabled: !!user?.defaultTeamId,
  })

  const skillsByCategory = useMemo(() => {
    const groups = new Map<number, { categoryName: string; skills: SkillCatalogEntryDto[] }>()
    for (const skill of allSkills ?? []) {
      if (!groups.has(skill.categoryId)) {
        groups.set(skill.categoryId, { categoryName: skill.categoryName, skills: [] })
      }
      groups.get(skill.categoryId)!.skills.push(skill)
    }
    return Array.from(groups.entries()).map(([categoryId, group]) => ({ categoryId, ...group }))
  }, [allSkills])

  const maxDuration = defaultTeam?.maxTrainingDuration ?? 120
  const maxPartDuration = defaultTeam?.maxTrainingPartDuration ?? 40

  // Defaults applied to activities created inline from this form.
  // Resolution: team value → system default (API AppSettings) → hard fallback.
  const newActivityDefaults = {
    personsMax: defaultTeam?.personsMax || sysDefaults?.maximalPersons || 30,
    durationMax: defaultTeam?.maxTrainingPartDuration || sysDefaults?.maxActivityDuration || 15,
  }
  const resolverRef = useRef(zodResolver(makeSchema(maxDuration, maxPartDuration)))
  useEffect(() => {
    resolverRef.current = zodResolver(makeSchema(maxDuration, maxPartDuration))
  }, [maxDuration, maxPartDuration])

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    getValues,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormData>({
    /* eslint-disable @typescript-eslint/no-explicit-any */
    resolver: ((values: any, ctx: any, options: any) =>
      resolverRef.current(values, ctx, options)) as any,
    /* eslint-enable @typescript-eslint/no-explicit-any */
    defaultValues: {
      name: '',
      duration: '',
      trainingParts: [],
      trainingGoalSkill1Id: null,
      trainingGoalSkill2Id: null,
      trainingGoalSkill3Id: null,
      noSpecificGoal: false,
      trainingTagIds: [],
      personsMin: 1,
      personsMax: 30,
      environment: 1,
      trainingAgeGroupIds: [],
      isIndividual: false,
    },
  })

  const unsavedGuard = useUnsavedChangesGuard()

  const { fields, append, insert, remove, move, replace } = useFieldArray({
    control,
    name: 'trainingParts',
  })

  // "Nový ze šablony": prefill the parts of a new training once the template arrives.
  const { data: prefillTemplate } = useQuery({
    queryKey: ['training-template', prefillTemplateId],
    queryFn: () => trainingTemplatesApi.getById(prefillTemplateId!),
    enabled: prefillTemplateId != null,
  })
  const prefilledRef = useRef(false)
  useEffect(() => {
    if (!prefillTemplate || prefilledRef.current) return
    prefilledRef.current = true
    replace(templateToFormParts(prefillTemplate))
  }, [prefillTemplate, replace])
  const newPart = (order: number) => ({
    id: -Date.now(),
    name: '',
    description: '',
    duration: 10,
    order,
    trainingGroups: [{ id: -Date.now(), activityId: null }],
  })

  // Pre-fill from existing training (edit mode)
  useEffect(() => {
    if (existingTraining) {
      formReady.current = false
      reset({
        name: existingTraining.name,
        duration: existingTraining.duration || '',
        trainingGoalSkill1Id: existingTraining.trainingGoalSkill1?.id ?? null,
        trainingGoalSkill2Id: existingTraining.trainingGoalSkill2?.id ?? null,
        trainingGoalSkill3Id: existingTraining.trainingGoalSkill3?.id ?? null,
        noSpecificGoal: existingTraining.noSpecificGoal ?? false,
        trainingTagIds: (existingTraining.trainingTags ?? [])
          .map((tt) => tt.tagId ?? tt.tag?.id ?? 0)
          .filter((tagId) => tagId > 0),
        trainingParts: (existingTraining.trainingParts ?? [])
          .slice()
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          .map((p, i) => ({
            id: p.id || -(i + 1),
            name: p.name ?? '',
            description: p.description ?? '',
            duration: p.duration,
            order: p.order,
            trainingGroups:
              p.trainingGroups && p.trainingGroups.length > 0
                ? p.trainingGroups.map((g, gi) => ({
                    id: g.id || -(gi + 1),
                    activityId: g.activity?.id ?? null,
                  }))
                : [{ id: -(i + 1) * 100, activityId: null }],
          })),
        personsMin: existingTraining.personsMin ?? 1,
        personsMax: existingTraining.personsMax ?? 30,
        environment: existingTraining.environment ?? 1,
        trainingAgeGroupIds: (existingTraining.trainingAgeGroups ?? []).map((ag) => ag.id),
        isIndividual: existingTraining.isIndividual ?? false,
      })
      requestAnimationFrame(() => {
        formReady.current = true
      })
    }
  }, [existingTraining, reset])

  // Pre-fill from an AI-generated draft (consume-once handoff from /trainings/generate)
  // or from the default team (create mode). The AI draft wins over team defaults —
  // this effect re-runs when the defaultTeam query resolves and must not clobber it.
  const [aiDraft] = useState(() => (!id ? useAiDraftStore.getState().consumeDraft() : null))
  useEffect(() => {
    if (!isEdit) {
      formReady.current = false
      if (aiDraft) {
        reset({
          name: aiDraft.name,
          duration: aiDraft.duration,
          trainingGoalSkill1Id: aiDraft.goalSkillIds[0] ?? null,
          trainingGoalSkill2Id: aiDraft.goalSkillIds[1] ?? null,
          trainingGoalSkill3Id: aiDraft.goalSkillIds[2] ?? null,
          trainingTagIds: aiDraft.goalTagIds,
          trainingParts: aiDraft.parts.map((p, i) => ({
            id: -(i + 1),
            name: p.name,
            description: p.description ?? '',
            duration: p.duration,
            order: i,
            trainingGroups:
              p.activities.length > 0
                ? p.activities.map((a, gi) => ({
                    id: -((i + 1) * 100 + gi),
                    activityId: a.activityId,
                  }))
                : [{ id: -(i + 1) * 100, activityId: null }],
          })),
          personsMin: aiDraft.personsMin,
          personsMax: aiDraft.personsMax,
          environment: 1,
          trainingAgeGroupIds: [aiDraft.ageGroupId],
          isIndividual: false,
        })
      } else {
        reset((prev) => ({
          ...prev,
          personsMin: defaultTeam?.personsMin ?? 15,
          personsMax: defaultTeam?.personsMax ?? 30,
          duration: defaultTeam?.defaultTrainingDuration ?? 90,
          environment: 1,
          trainingAgeGroupIds: defaultTeam?.ageGroupId ? [defaultTeam.ageGroupId] : [],
        }))
      }
      requestAnimationFrame(() => {
        formReady.current = true
      })
    }
  }, [defaultTeam, isEdit, reset, aiDraft])

  // Someone else's training (no direct edit right): a coach may still open and change it, but the
  // result is saved as a NEW training owned by the caller (create instead of update).
  const isForeign = isEdit && isForeignItem(existingTraining, user, isAdmin)

  const mutation = useMutation({
    mutationFn: (data: FormData) => {
      const findSkill = (skillId: number | null | undefined): SkillDto | undefined => {
        const entry = skillId != null ? allSkills?.find((s) => s.skillId === skillId) : undefined
        return entry
          ? {
              id: entry.skillId,
              name: entry.skillName,
              skillCategoryId: entry.categoryId,
              skillCategoryName: entry.categoryName,
            }
          : undefined
      }
      const findTag = (tagId: number): TagDto | undefined => allTags?.find((tg) => tg.id === tagId)

      const kdokolivId = allAgeGroups?.find((ag) => ag.name === 'Kdokoliv')?.id
      const ageGroupIds =
        data.trainingAgeGroupIds.length === 0 && kdokolivId != null
          ? [kdokolivId]
          : data.trainingAgeGroupIds

      const dto = {
        id: isEdit && !isForeign ? Number(id) : 0,
        name:
          isForeign && data.name.trim() === existingTraining?.name
            ? `${data.name} - kopie`
            : data.name,
        duration: Number(data.duration) || 0,
        trainingGoalSkill1: findSkill(data.trainingGoalSkill1Id),
        trainingGoalSkill2: findSkill(data.trainingGoalSkill2Id),
        trainingGoalSkill3: findSkill(data.trainingGoalSkill3Id),
        noSpecificGoal: data.noSpecificGoal ?? false,
        trainingTags: data.trainingTagIds.map((tagId) => ({ id: 0, tagId, tag: findTag(tagId) })),
        trainingParts: data.trainingParts.map((p, i) => ({
          id: p.id > 0 && !isForeign ? p.id : 0,
          name: p.name,
          description: p.description ?? '',
          duration: p.duration,
          order: i + 1,
          trainingGroups: (p.trainingGroups ?? []).map((g) => {
            const activity =
              g.activityId != null ? allActivities.find((a) => a.id === g.activityId) : undefined
            // Never silently drop a chosen activity: the server would save the group with no activity.
            if (g.activityId != null && !activity)
              throw new Error(t('trainings.formActivityMissing'))
            return { id: g.id > 0 && !isForeign ? g.id : 0, activity }
          }) as TrainingGroupDto[],
        })) as TrainingPartDto[],
        personsMin: data.personsMin !== '' ? Number(data.personsMin) : undefined,
        personsMax: data.personsMax !== '' ? Number(data.personsMax) : undefined,
        environment: data.environment,
        trainingAgeGroups: ageGroupIds.map((id) => ({ id, name: '', description: '' })),
        isIndividual: data.isIndividual ?? false,
      }
      return isEdit && !isForeign ? trainingsApi.update(Number(id), dto) : trainingsApi.create(dto)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      if (isEdit) {
        queryClient.invalidateQueries({ queryKey: ['training', id] })
      }
      formReady.current = false
      reset(getValues())
      unsavedGuard.markClean()
      requestAnimationFrame(() => {
        formReady.current = true
      })
      toast.success(isForeign ? t('trainings.savedAsCopy') : t('trainings.formSaved'))
      // Re-run the similarity check against the just-saved state.
      // In create mode `isEdit`/`id` haven't updated yet, so pass the server-assigned id
      // explicitly to ensure the training is excluded from its own match list.
      const savedId = (saved as TrainingDto | undefined)?.id ?? (isEdit ? Number(id) : undefined)
      runSimilarityCheck(savedId)
      // After a *create*, move into the edit route for the new training so a page refresh
      // (or shared URL) lands on the saved training, not a blank "new training" form.
      if ((!isEdit || isForeign) && savedId != null) {
        navigate(`/trainings/${savedId}/edit`, { replace: true })
      }
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err instanceof Error && err.message === t('trainings.formActivityMissing')
          ? err.message
          : t('trainings.formSaveFailed'))
      toast.error(msg)
    },
  })

  const minPartsDurationPercent = defaultTeam?.minPartsDurationPercent ?? 95

  const validateMutation = useMutation({
    mutationFn: () => trainingsApi.validate(Number(id), minPartsDurationPercent),
    onSuccess: (data) => {
      // Update cached isDraft immediately so badge reflects new state
      queryClient.setQueryData(['training', id], (old: { isDraft: boolean } | undefined) =>
        old ? { ...old, isDraft: data.isDraft } : old
      )
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      setValidationResult({ ...data, name: existingTraining?.name ?? watch('name') })

      if (data.isDraft) {
        const current = getValues()
        const missing: Array<{
          label: string
          key: keyof FormData
          value: string | number | number[]
        }> = []

        if (!Number(current.duration)) {
          const val = defaultTeam?.defaultTrainingDuration ?? 90
          missing.push({
            label: t('trainings.fillDurationLabel', { val }),
            key: 'duration',
            value: val,
          })
        }

        if (missing.length > 0) setFillDefaults(missing)
      }
    },
  })

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const { data: deleteUsage, isLoading: deleteUsageLoading } = useQuery({
    queryKey: ['training-usage', id],
    queryFn: () => trainingsApi.getUsage(Number(id)),
    enabled: deleteOpen && isEdit,
  })

  const deleteMutation = useMutation({
    mutationFn: () => trainingsApi.delete(Number(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setDeleteOpen(false)
      navigate('/trainings')
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      setDeleteError(e?.response?.data?.message ?? e?.message ?? t('trainings.deleteFailed'))
    },
  })

  // Not the author: nothing is saved unless the user confirms it becomes their own copy.
  const saveGuarded = useCallback(
    (data: FormData, proceed: () => void = () => mutation.mutate(data)) => {
      if (isForeign)
        confirm(t('trainings.foreignCopyConfirm'), proceed, t('trainings.foreignCopyTitle'))
      else proceed()
    },
    [isForeign, confirm, t, mutation]
  )

  const copyMutation = useMutation({
    mutationFn: async () => {
      if (!existingTraining) throw new Error(t('trainings.trainingNotLoaded'))
      const clone: Partial<TrainingDto> = {
        ...existingTraining,
        id: 0,
        name: `${existingTraining.name} - kopie`,
        isDraft: true,
        validationErrors: undefined,
        createdByUserId: undefined,
        createdByUserName: undefined,
        trainingParts: (existingTraining.trainingParts ?? []).map((p) => ({
          ...p,
          id: 0,
          trainingGroups: (p.trainingGroups ?? []).map((g) => ({ ...g, id: 0 })),
        })),
      }
      return trainingsApi.create(clone)
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      if (created?.id) {
        navigate(`/trainings/${created.id}/edit`)
      }
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        t('trainings.formCopyFailed')
      toast.error(msg)
    },
  })

  const handleConfirmFillDefaults = useCallback(() => {
    if (!fillDefaults) return
    fillDefaults.forEach(({ key, value }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setValue(key, value as any)
    })
    setFillDefaults(null)
    handleSubmit((data) => {
      saveGuarded(data)
    })()
  }, [fillDefaults, setValue, handleSubmit, saveGuarded])

  // Drawing flow handlers
  const handleStartDrawActivity = useCallback((partIndex: number, groupIndex: number) => {
    setDrawingTarget({ partIndex, groupIndex })
    setDrawingOpen(true)
  }, [])

  const handleDrawingSaved = useCallback((data: DrawingSaveData) => {
    setPendingDrawing(data)
    setDrawingOpen(false)
  }, [])

  const drawingTargetRef = useRef(drawingTarget)
  drawingTargetRef.current = drawingTarget

  const handleActivityCreated = useCallback(
    (activityId: number, name: string) => {
      const target = drawingTargetRef.current
      if (target) {
        const fieldName = `trainingParts.${target.partIndex}.trainingGroups.${target.groupIndex}.activityId`
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setValue(fieldName as any, activityId)
        // Auto-fill part name if empty
        const currentPartName = getValues(`trainingParts.${target.partIndex}.name`)
        if (!currentPartName?.trim()) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          setValue(`trainingParts.${target.partIndex}.name` as any, name)
        }
      } else {
        console.warn('[DrawActivity] target is null!')
      }
      setPendingDrawing(null)
      setDrawingTarget(null)
    },
    [setValue, getValues]
  )

  // DnD
  const sensors = useSensors(useSensor(PointerSensor))
  const [dragOverPartId, setDragOverPartId] = useState<string | number | null>(null)
  const [draggingSelectedActivity, setDraggingSelectedActivity] = useState<ActivityDto | null>(null)

  const handleDragOver = (event: DragOverEvent) => {
    if (event.active.data.current?.type === 'selected-activity' && event.over) {
      setDragOverPartId(event.over.id)
    } else {
      setDragOverPartId(null)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDragOverPartId(null)
    setDraggingSelectedActivity(null)

    // Activity drop from selected activities panel
    if (active.data.current?.type === 'selected-activity' && over) {
      const activity = active.data.current.activity as ActivityDto
      const partIndex = fields.findIndex((f) => f.id === over.id)
      if (partIndex >= 0) {
        const currentGroups = getValues(`trainingParts.${partIndex}.trainingGroups`) || []
        // Fill an existing empty group instead of appending a new one
        const emptyGroupIndex = currentGroups.findIndex(
          (g: { activityId?: number | null }) => g.activityId == null
        )
        if (emptyGroupIndex >= 0) {
          setValue(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            `trainingParts.${partIndex}.trainingGroups.${emptyGroupIndex}.activityId` as any,
            activity.id
          )
        } else {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          setValue(`trainingParts.${partIndex}.trainingGroups` as any, [
            ...currentGroups,
            { id: -Date.now(), activityId: activity.id },
          ])
        }
        // Auto-fill part name if empty
        const currentPartName = getValues(`trainingParts.${partIndex}.name`)
        if (!currentPartName?.trim()) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          setValue(`trainingParts.${partIndex}.name` as any, activity.name)
        }
      }
      return
    }

    // Existing sort logic
    if (over && active.id !== over.id) {
      const oldIndex = fields.findIndex((f) => f.id === active.id)
      const newIndex = fields.findIndex((f) => f.id === over.id)
      move(oldIndex, newIndex)
    }
  }

  const handleDragStart = (event: { active: { data: { current?: Record<string, unknown> } } }) => {
    if (event.active.data.current?.type === 'selected-activity') {
      setDraggingSelectedActivity(event.active.data.current.activity as ActivityDto)
    }
  }

  // Live validation state — useWatch re-renders on any nested change (activity/group add/remove)
  const allFormValues = useWatch({ control })

  // Track unsaved changes via RHF's own dirty flag. This ignores programmatic
  // setValue calls (auto-compute of personsMin/Max, environment, age groups etc.)
  // and reacts only to user-driven changes via register/useFieldArray.
  const formReady = useRef(false)
  useEffect(() => {
    if (!formReady.current) return
    if (isDirty) unsavedGuard.markDirty()
    else unsavedGuard.markClean()
  }, [isDirty, unsavedGuard])

  const watchedParts = useMemo(
    () => allFormValues.trainingParts ?? [],
    [allFormValues.trainingParts]
  )
  const watchedDuration = allFormValues.duration ?? ''
  const partsSum = watchedParts.reduce((s, p) => s + (Number(p.duration) || 0), 0)
  const totalDuration = Number(watchedDuration) || 0
  const minPartsSum =
    totalDuration > 0 ? Math.floor((minPartsDurationPercent / 100) * totalDuration) : 0
  const durationMismatch =
    totalDuration > 0 &&
    watchedParts.length > 0 &&
    (partsSum > totalDuration || partsSum < minPartsSum)

  // Goal toggle helpers
  const watchGoal1 = watch('trainingGoalSkill1Id')
  const watchGoal2 = watch('trainingGoalSkill2Id')
  const watchGoal3 = watch('trainingGoalSkill3Id')
  const watchNoSpecificGoal = watch('noSpecificGoal')
  const selectedGoalIds = [watchGoal1, watchGoal2, watchGoal3].filter((x) => x != null) as number[]

  const isComplete = isEdit
    ? existingTraining?.isDraft === false
    : totalDuration > 0 &&
      watchedParts.length > 0 &&
      partsSum === totalDuration &&
      watch('name').length > 0 &&
      (selectedGoalIds.length > 0 || !!watchNoSpecificGoal)

  // Goal coverage calculation (mirrors backend GetGoalSkillActivitiesDuration, #163)
  const GOAL_MIN_PERCENT = 25
  const goalMatchingDuration = watchedParts.reduce((sum, part) => {
    const hasMatch = (part.trainingGroups ?? []).some((g) => {
      if (!g.activityId) return false
      const activity = allActivities.find((a) => a.id === g.activityId)
      return (
        activity?.activitySkills?.some(
          (s) => s.skillId != null && selectedGoalIds.includes(s.skillId)
        ) ?? false
      )
    })
    return hasMatch ? sum + (Number(part.duration) || 0) : sum
  }, 0)
  const requiredGoalDuration =
    totalDuration > 0 ? Math.floor((GOAL_MIN_PERCENT / 100) * totalDuration) : 0
  const goalPercent =
    totalDuration > 0 ? Math.round((goalMatchingDuration / totalDuration) * 100) : 0
  const meetsGoalCoverage = watchNoSpecificGoal || goalMatchingDuration >= requiredGoalDuration
  const showGoalProgress =
    selectedGoalIds.length > 0 && totalDuration > 0 && watchedParts.length > 0

  // Per-goal-skill duration percentage — deps use serialized keys for stable memo
  const partsFingerprint = JSON.stringify(
    watchedParts.map((p) => ({
      d: p.duration,
      g: (p.trainingGroups ?? []).map((g) => g.activityId ?? 0),
    }))
  )
  const relevantGoalIds = [...selectedGoalIds, ...suggestedGoalIds]
  const goalsFingerprint = relevantGoalIds.join(',')

  const goalTagPercents = useMemo(() => {
    if (totalDuration <= 0 || relevantGoalIds.length === 0) return new Map<number, number>()
    const skillDur = new Map<number, number>()
    for (const part of watchedParts) {
      const dur = Number(part.duration) || 0
      for (const g of part.trainingGroups ?? []) {
        if (!g.activityId) continue
        const activity = allActivities.find((a) => a.id === g.activityId)
        if (!activity?.activitySkills) continue
        for (const s of activity.activitySkills) {
          if (s.skillId == null || !relevantGoalIds.includes(s.skillId)) continue
          skillDur.set(s.skillId, (skillDur.get(s.skillId) ?? 0) + dur)
        }
      }
    }
    const result = new Map<number, number>()
    for (const [id, dur] of skillDur) {
      result.set(id, Math.round((dur / totalDuration) * 100))
    }
    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partsFingerprint, goalsFingerprint, totalDuration, allActivities])

  const maxGoalPercent = useMemo(() => {
    let max = 0
    for (const v of goalTagPercents.values()) {
      if (v > max) max = v
    }
    return max
  }, [goalTagPercents])

  const watchAgeGroupIds = watch('trainingAgeGroupIds')

  // Auto-compute age groups, environment, and player counts from activities in parts.
  // Gated on formReady so the initial reset() from existingTraining/defaultTeam isn't
  // overwritten with computed values — that would make isDirty true on mount and trigger
  // the unsaved-changes guard even though the user hasn't edited anything.
  const partsActivityFingerprint = JSON.stringify(
    watchedParts.flatMap((p) => (p.trainingGroups ?? []).map((g) => g.activityId)).filter(Boolean)
  )
  useEffect(() => {
    if (!formReady.current) return
    const activityIds = watchedParts
      .flatMap((p) => (p.trainingGroups ?? []).map((g) => g.activityId))
      .filter((id): id is number => id != null)
    const activities = activityIds
      .map((aid) => allActivities.find((a) => a.id === aid))
      .filter((a): a is ActivityDto => a != null)

    if (activities.length === 0) {
      setValue('personsMin', 1)
      setValue('personsMax', 30)
      setValue('environment', 0)
      setValue('trainingAgeGroupIds', [])
      return
    }

    const mins = activities.map((a) => a.personsMin).filter((v): v is number => v != null && v > 0)
    setValue('personsMin', mins.length ? Math.max(...mins) : 1)

    const maxes = activities.map((a) => a.personsMax).filter((v): v is number => v != null && v > 0)
    setValue('personsMax', maxes.length ? Math.max(...maxes) : 30)

    const envMap: Record<string, number> = { Indoor: 1, Outdoor: 2, Anywhere: 0 }
    const envs = [...new Set(activities.map((a) => a.environment).filter(Boolean))]
    setValue('environment', envs.length === 1 ? (envMap[envs[0]!] ?? 0) : 0)

    const ageGroupIds = [
      ...new Set(
        activities.flatMap((a) =>
          (a.activityAgeGroups ?? [])
            .map((ag) => ag.ageGroupId)
            .filter((gid): gid is number => gid != null)
        )
      ),
    ]
    setValue('trainingAgeGroupIds', ageGroupIds)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partsActivityFingerprint, allActivities, setValue])

  // Debounced similarity check — fires 500ms after activities or duration change.
  // The fingerprint below depends only on activity ids + per-part durations + total duration,
  // so name/description/tag changes don't trigger it.
  const similarityFingerprint = useMemo(
    () =>
      JSON.stringify({
        d: totalDuration,
        p: watchedParts.map((p) => ({
          d: Number(p.duration) || 0,
          a: (p.trainingGroups ?? []).map((g) => g.activityId ?? 0).filter((v) => v > 0),
        })),
      }),
    [totalDuration, watchedParts]
  )

  // Build the draft DTO sent to the similarity endpoint from the cached fingerprint.
  // Factored out so it can be reused by the debounced editor effect and by post-save re-checks.
  const buildSimilarityDraft = useCallback(
    (targetIdOverride?: number): Partial<TrainingDto> | null => {
      const parsed = JSON.parse(similarityFingerprint) as {
        d: number
        p: { d: number; a: number[] }[]
      }
      const hasAnyActivity = parsed.p.some((p) => p.a.length > 0)
      if (!hasAnyActivity || parsed.d <= 0) return null
      const targetId = targetIdOverride ?? (isEdit ? Number(id) : 0)
      return {
        id: targetId,
        duration: parsed.d,
        trainingParts: parsed.p.map((p, i) => ({
          id: 0,
          order: i + 1,
          duration: p.d,
          trainingGroups: p.a.map((aid) => ({ id: 0, activity: { id: aid } as ActivityDto })),
        })) as TrainingPartDto[],
      }
    },
    [similarityFingerprint, isEdit, id]
  )

  const runSimilarityCheck = useCallback(
    async (targetIdOverride?: number) => {
      const draft = buildSimilarityDraft(targetIdOverride)
      if (!draft) {
        setSimilarMatches([])
        setSimilarityChecking(false)
        return
      }
      setSimilarityChecking(true)
      try {
        const res = await trainingsApi.similarityCheck(draft)
        setSimilarMatches(res)
        setSimilarityDismissed(false)
      } catch {
        setSimilarMatches([])
      } finally {
        setSimilarityChecking(false)
      }
    },
    [buildSimilarityDraft]
  )

  useEffect(() => {
    const draft = buildSimilarityDraft()
    if (!draft) {
      setSimilarMatches([])
      setSimilarityChecking(false)
      return
    }

    setSimilarityChecking(true)
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const res = await trainingsApi.similarityCheck(draft)
        if (!cancelled) {
          setSimilarMatches(res)
          setSimilarityChecking(false)
          setSimilarityDismissed(false)
        }
      } catch {
        if (!cancelled) {
          setSimilarMatches([])
          setSimilarityChecking(false)
        }
      }
    }, 500)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [buildSimilarityDraft])

  const tierAMatches = useMemo(() => similarMatches.filter((m) => m.tier === 'A'), [similarMatches])

  const toggleGoal = useCallback(
    (skillId: number) => {
      const slots = [
        { key: 'trainingGoalSkill1Id' as const, val: watchGoal1 },
        { key: 'trainingGoalSkill2Id' as const, val: watchGoal2 },
        { key: 'trainingGoalSkill3Id' as const, val: watchGoal3 },
      ]
      const existing = slots.find((s) => s.val === skillId)
      if (existing) {
        setValue(existing.key, null, { shouldDirty: true })
      } else {
        const free = slots.find((s) => s.val == null)
        if (free) setValue(free.key, skillId, { shouldDirty: true })
      }
      setSuggestedGoalIds([])
    },
    [watchGoal1, watchGoal2, watchGoal3, setValue]
  )

  const computeTopGoals = useCallback(() => {
    const skillDuration = new Map<number, number>()
    for (const part of watchedParts) {
      const dur = Number(part.duration) || 0
      for (const g of part.trainingGroups ?? []) {
        if (!g.activityId) continue
        const activity = allActivities.find((a) => a.id === g.activityId)
        if (!activity?.activitySkills) continue
        for (const s of activity.activitySkills) {
          if (s.skillId == null) continue
          skillDuration.set(s.skillId, (skillDuration.get(s.skillId) ?? 0) + dur)
        }
      }
    }
    return [...skillDuration.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => id)
  }, [watchedParts, allActivities])

  // Apply goals directly (used by auto mode)
  const applyGoals = useCallback(
    (top3: number[]) => {
      setValue('trainingGoalSkill1Id', top3[0] ?? null, { shouldDirty: true })
      setValue('trainingGoalSkill2Id', top3[1] ?? null, { shouldDirty: true })
      setValue('trainingGoalSkill3Id', top3[2] ?? null, { shouldDirty: true })
      setSuggestedGoalIds([])
    },
    [setValue]
  )

  // Manual "Navrhnout" — only highlight, don't apply
  const suggestGoals = useCallback(() => {
    setSuggestedGoalIds(computeTopGoals())
  }, [computeTopGoals])

  // Auto-suggest goals when checkbox is on and parts change
  const prevPartsFingerprint = useRef(partsFingerprint)
  useEffect(() => {
    if (!autoGoals) {
      prevPartsFingerprint.current = partsFingerprint
      return
    }
    if (partsFingerprint !== prevPartsFingerprint.current) {
      prevPartsFingerprint.current = partsFingerprint
      applyGoals(computeTopGoals())
    }
  }, [autoGoals, partsFingerprint, computeTopGoals, applyGoals])

  const generateName = useCallback(() => {
    const goalNames = [watchGoal1, watchGoal2, watchGoal3]
      .filter((id): id is number => id != null)
      .map((id) => allSkills?.find((s) => s.skillId === id)?.skillName)
      .filter((n): n is string => !!n)

    const ageNames = (watchAgeGroupIds ?? [])
      .map((id) => allAgeGroups?.find((ag) => ag.id === id)?.name)
      .filter((n): n is string => !!n && n !== 'Kdokoliv')

    const duration = Number(watch('duration')) || 0
    const isIndividual = watch('isIndividual')

    const mainPartName =
      watchedParts.length > 0
        ? [...watchedParts]
            .sort((a, b) => (Number(b.duration) || 0) - (Number(a.duration) || 0))[0]
            ?.name?.trim() || ''
        : ''

    const parts: string[] = []
    if (isIndividual) parts.push('Individuální')
    if (mainPartName) parts.push(mainPartName)
    if (goalNames.length > 0) parts.push(goalNames.join(', '))
    if (ageNames.length > 0) parts.push(ageNames.join(', '))
    if (duration > 0) parts.push(`${duration} min`)

    const baseName = parts.join(' – ') || 'Nový trénink'

    const toRoman = (n: number): string => {
      const vals = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1]
      const syms = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I']
      let result = ''
      for (let i = 0; i < vals.length; i++) {
        while (n >= vals[i]) {
          result += syms[i]
          n -= vals[i]
        }
      }
      return result
    }

    const otherTrainings = (allTrainings ?? []).filter((tr) => tr.id !== (isEdit ? Number(id) : 0))
    const basePattern = new RegExp(
      `^${baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( [IVXLCDM]+)?$`
    )
    const matches = otherTrainings.filter((tr) => basePattern.test(tr.name))

    if (matches.length === 0) {
      setValue('name', baseName)
    } else {
      setValue('name', `${baseName} ${toRoman(matches.length + 1)}`)
    }
  }, [
    watchGoal1,
    watchGoal2,
    watchGoal3,
    watchAgeGroupIds,
    watchedParts,
    allSkills,
    allAgeGroups,
    allTrainings,
    watch,
    setValue,
    isEdit,
    id,
  ])

  const { prevId, nextId } = useMemo(() => {
    if (!isEdit || !allTrainings || allTrainings.length === 0)
      return { prevId: null as number | null, nextId: null as number | null }
    const sorted = [...allTrainings].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', 'cs')
    )
    const idx = sorted.findIndex((tr) => tr.id === Number(id))
    if (idx === -1) return { prevId: null as number | null, nextId: null as number | null }
    return {
      prevId: idx > 0 ? sorted[idx - 1].id : null,
      nextId: idx < sorted.length - 1 ? sorted[idx + 1].id : null,
    }
  }, [allTrainings, id, isEdit])

  if (isEdit && loadingTraining) return <LoadingSpinner />

  // Admin, the author, or (per server) a coach from the author's club can edit
  if (isForeign && !isCoach) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">{t('trainings.formPermissions')}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => navigate('/trainings')}>
          {t('trainings.formBackToList')}
        </Button>
      </div>
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="z-20 -mx-4 -mt-4 mb-6 space-y-3 border-b border-gray-200 bg-gray-50 px-4 pb-3 pt-4 sm:sticky sm:-top-4 lg:-top-6 lg:-mx-6 lg:-mt-6 lg:px-6 lg:pt-6">
        {/* Title row */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/trainings')}
            className="flex-shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            title={t('trainings.formBackTitle')}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          {isEdit && (
            <>
              <button
                type="button"
                disabled={prevId == null}
                onClick={() => prevId != null && navigate(`/trainings/${prevId}/edit`)}
                className="flex-shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                title={t('trainings.formPrevTraining')}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={nextId == null}
                onClick={() => nextId != null && navigate(`/trainings/${nextId}/edit`)}
                className="flex-shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                title={t('trainings.formNextTraining')}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold text-gray-900">
              {isEdit ? t('trainings.editTraining') : t('trainings.newTraining')}
            </h1>
            {isEdit && existingTraining?.createdByUserName && (
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-gray-400">
                <User className="h-3 w-3 flex-shrink-0" />
                {existingTraining.createdByUserName}
              </p>
            )}
          </div>
        </div>

        {/* Actions row — wraps within page width */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isCoach && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setInsertTemplateOpen(true)}
                className="whitespace-nowrap"
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only">
                  {t('trainingTemplates.insertFromTemplate')}
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSaveTemplateOpen(true)}
                disabled={fields.length === 0}
                className="whitespace-nowrap"
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only">{t('trainingTemplates.saveAsShort')}</span>
              </Button>
            </>
          )}
          {isEdit && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPreviewOpen(true)}
                className="whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only">{t('trainings.formPreview')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScheduleOpen(true)}
                className="whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only">{t('trainings.schedule')}</span>
              </Button>
              <HideForGuest>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={downloadingPdf}
                  onClick={() => setShowPdfOptions(true)}
                  className="whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span className="sr-only sm:not-sr-only">PDF</span>
                </Button>
              </HideForGuest>
              {isCoach && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={copyMutation.isPending}
                  onClick={() => copyMutation.mutate()}
                  title={t('trainings.formCopyTitle')}
                  className="whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span className="sr-only sm:not-sr-only">{t('common.copy')}</span>
                </Button>
              )}
              {isCoach && (existingTraining?.trainingParts?.length ?? 0) > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    primeAudio()
                    startLive({
                      trainingId: Number(id),
                      trainingName: existingTraining?.name ?? getValues('name'),
                    })
                  }}
                  className="whitespace-nowrap"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span className="sr-only sm:not-sr-only">{t('liveTraining.start')}</span>
                </Button>
              )}
              {isAdmin && !isForeign && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDeleteError(null)
                    setDeleteOpen(true)
                  }}
                  title={t('trainings.deleteTitle')}
                  className="whitespace-nowrap text-red-600 hover:bg-red-50 border-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sr-only sm:not-sr-only">{t('common.delete')}</span>
                </Button>
              )}
            </>
          )}
          {isEdit ? (
            <button
              type="button"
              title={t('trainings.formValidateTitle')}
              disabled={validateMutation.isPending}
              onClick={() => validateMutation.mutate()}
              className={`flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-opacity hover:opacity-75 disabled:opacity-50 ${
                isComplete ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'
              }`}
            >
              {validateMutation.isPending ? (
                <ShieldCheck className="h-3.5 w-3.5 animate-pulse" />
              ) : isComplete ? (
                <CheckCircle className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              <span className="sr-only sm:not-sr-only">
                {isComplete ? t('trainings.statusComplete') : t('trainings.statusDraft')}
              </span>
            </button>
          ) : isComplete ? (
            <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
              <CheckCircle className="h-3.5 w-3.5" />{' '}
              <span className="sr-only sm:not-sr-only">{t('trainings.statusComplete')}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-yellow-50 px-3 py-1 text-xs font-medium text-yellow-700">
              <AlertTriangle className="h-3.5 w-3.5" />{' '}
              <span className="sr-only sm:not-sr-only">{t('trainings.statusDraft')}</span>
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setHelpOpen(true)}
            className="whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only">{t('common.help')}</span>
          </Button>

          <div className="hidden h-5 w-px bg-gray-200 sm:block" />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
            onClick={() => navigate('/trainings')}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="training-form"
            size="sm"
            className="whitespace-nowrap"
            loading={isSubmitting || mutation.isPending}
          >
            {isEdit ? t('trainings.formSaveChanges') : t('trainings.formSave')}
          </Button>
        </div>
      </div>

      {!similarityDismissed && (
        <SimilarityBanner
          matches={similarMatches}
          isChecking={similarityChecking && similarMatches.length === 0}
          onDismiss={() => setSimilarityDismissed(true)}
          onCompare={similarMatches.length > 0 ? () => setCompareOpen(true) : undefined}
        />
      )}

      {isForeign && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {t('trainings.foreignCopyNotice')}
        </p>
      )}

      <form
        id="training-form"
        onSubmit={handleSubmit((data) => {
          saveGuarded(data, () => {
            if (tierAMatches.length > 0) {
              setPendingSaveData(data)
              return
            }
            mutation.mutate(data)
          })
        })}
        className="space-y-6"
      >
        {/* Basic info */}
        <Card>
          <CardContent className="space-y-4 py-4">
            <div>
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    label={t('trainings.formTitle')}
                    placeholder={t('trainings.formTitlePlaceholder')}
                    error={errors.name?.message ? t(errors.name.message) : undefined}
                    {...register('name')}
                  />
                </div>
                <button
                  type="button"
                  onClick={generateName}
                  title={t('trainings.formSuggestNameTitle')}
                  className="mb-[1px] flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600 hover:border-sky-300 hover:text-sky-600 transition-colors whitespace-nowrap"
                >
                  {t('trainings.formSuggestName')}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-6">
              <div className="w-44">
                <Input
                  label={t('trainings.formDuration')}
                  type="number"
                  min={0}
                  max={120}
                  placeholder={t('trainings.formDurationPlaceholder')}
                  error={errors.duration?.message ? t(errors.duration.message) : undefined}
                  {...register('duration')}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 pb-[1px]">
                <Controller
                  name="isIndividual"
                  control={control}
                  render={({ field }) => (
                    <input
                      type="checkbox"
                      checked={field.value ?? false}
                      onChange={(e) => field.onChange(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                    />
                  )}
                />
                <div>
                  <span className="text-sm font-medium text-gray-700">
                    {t('trainings.formIndividual')}
                  </span>
                  <p className="text-xs text-gray-400">{t('trainings.formIndividualDesc')}</p>
                </div>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Goals — cílové dovednosti (#163), max 3, primární validovaný koncept */}
        <Card>
          <CardContent className="py-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-medium text-gray-700">{t('trainings.formGoals')}</p>
              {watchedParts.length > 0 && !watchNoSpecificGoal && (
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-500">
                    <input
                      type="checkbox"
                      checked={autoGoals}
                      onChange={(e) => {
                        setAutoGoals(e.target.checked)
                        if (e.target.checked) {
                          applyGoals(computeTopGoals())
                        }
                        setSuggestedGoalIds([])
                      }}
                      className="h-3.5 w-3.5 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                    />
                    {t('trainings.formAutoGoals')}
                  </label>
                  {!autoGoals && (
                    <button
                      type="button"
                      onClick={suggestGoals}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600 transition-colors hover:border-sky-300 hover:text-sky-600"
                      title={t('trainings.formSuggestNameTitle')}
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      {t('trainings.formSuggestGoals')}
                    </button>
                  )}
                </div>
              )}
            </div>

            <label className="mb-3 flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
              <Controller
                name="noSpecificGoal"
                control={control}
                render={({ field }) => (
                  <input
                    type="checkbox"
                    checked={field.value ?? false}
                    onChange={(e) => {
                      field.onChange(e.target.checked)
                      if (e.target.checked) applyGoals([])
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                  />
                )}
              />
              <div>
                <span className="text-sm font-medium text-gray-700">
                  {t('trainings.formNoSpecificGoal')}
                </span>
                <p className="text-xs text-gray-400">{t('trainings.formNoSpecificGoalDesc')}</p>
              </div>
            </label>

            {!watchNoSpecificGoal && (
              <div className="flex flex-col flex-wrap gap-3 sm:flex-row sm:items-start">
                {skillsByCategory.map((group) => {
                  const catPalette = skillPalette(group.categoryId)
                  return (
                    <div
                      key={group.categoryId}
                      className="rounded-lg border p-3 sm:min-w-[220px] sm:flex-1"
                      style={{
                        backgroundColor: catPalette.categoryBg,
                        borderColor: catPalette.categoryBorder,
                      }}
                    >
                      <p
                        className="mb-2 text-xs font-semibold uppercase tracking-wide"
                        style={{ color: catPalette.categoryText }}
                      >
                        {group.categoryName}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {group.skills.map((skill, idx) => {
                          const isSelected = selectedGoalIds.includes(skill.skillId)
                          const isSuggested =
                            !isSelected && suggestedGoalIds.includes(skill.skillId)
                          const canSelect = isSelected || selectedGoalIds.length < 3
                          const disabled = !canSelect && !isSuggested
                          const pct = goalTagPercents.get(skill.skillId)
                          const isDominant =
                            isSelected &&
                            pct != null &&
                            pct > 0 &&
                            pct === maxGoalPercent &&
                            selectedGoalIds.length > 1
                          const palette = skillPalette(group.categoryId, idx, group.skills.length)
                          const style = disabled
                            ? undefined
                            : isSelected
                              ? {
                                  backgroundColor: palette.activeBg,
                                  borderColor: palette.activeBorder,
                                  color: '#fff',
                                }
                              : isSuggested
                                ? {
                                    backgroundColor: palette.idleBg,
                                    borderColor: palette.activeBorder,
                                    borderStyle: 'dashed' as const,
                                    color: palette.categoryText,
                                  }
                                : {
                                    backgroundColor: palette.idleBg,
                                    borderColor: palette.idleBorder,
                                    color: palette.idleText,
                                  }
                          return (
                            <button
                              key={skill.skillId}
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleGoal(skill.skillId)}
                              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                                disabled
                                  ? 'cursor-not-allowed border-gray-100 bg-gray-50 text-gray-300'
                                  : isDominant
                                    ? 'ring-2 ring-white ring-offset-1'
                                    : ''
                              }`}
                              style={style}
                            >
                              {skill.skillName}
                              {isSelected && pct != null && pct > 0 && (
                                <span className="ml-1.5 text-xs opacity-80">{pct}%</span>
                              )}
                              {isSuggested && pct != null && pct > 0 && (
                                <span className="ml-1.5 text-xs opacity-70">{pct}%</span>
                              )}
                              {isSuggested && <span className="ml-1 text-xs opacity-70">✦</span>}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
                {skillsByCategory.length === 0 && (
                  <p className="text-sm text-gray-400">{t('trainings.noGoalsFound')}</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Doplňující štítky (#163) — neomezené, jen informativní, bez vlivu na validaci */}
        <Card>
          <CardContent className="py-4">
            <p className="mb-3 text-sm font-medium text-gray-700">{t('trainings.formTags')}</p>
            <Controller
              name="trainingTagIds"
              control={control}
              render={({ field }) => (
                <TagMultiPicker
                  tags={allTags ?? []}
                  selectedIds={field.value ?? []}
                  onChange={field.onChange}
                />
              )}
            />
          </CardContent>
        </Card>

        {/* Parts */}
        <Card>
          <CardContent className="py-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-gray-700">{t('trainings.formParts')}</p>
                {watchedParts.length > 0 && (
                  <p className="text-xs text-gray-400">
                    {t('trainings.partsSum', { sum: partsSum })}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {showImages && (
                  <button
                    type="button"
                    onClick={() => setShowAllImages((v) => !v)}
                    className="rounded border border-gray-200 px-2 py-1 text-xs text-gray-500 transition-colors hover:border-sky-300 hover:text-sky-600"
                  >
                    {showAllImages
                      ? t('trainings.showDefaultImages')
                      : t('trainings.showAllImages')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowImages((v) => !v)}
                  className={`rounded border px-2 py-1 text-xs transition-colors ${
                    showImages
                      ? 'border-sky-400 bg-sky-50 text-sky-700'
                      : 'border-gray-200 text-gray-500 hover:border-sky-300 hover:text-sky-600'
                  }`}
                >
                  {showImages ? t('trainings.hideImages') : t('trainings.showImages')}
                </button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append(newPart(fields.length + 1))}
                >
                  <Plus className="h-4 w-4" />
                  {t('trainings.formAddPart')}
                </Button>
              </div>
            </div>

            {showGoalProgress && (
              <div className="mb-3 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-600">
                    {t('trainings.formGoalProgress')}
                  </span>
                  <span
                    className={meetsGoalCoverage ? 'font-medium text-green-600' : 'text-orange-600'}
                  >
                    {goalMatchingDuration} / {totalDuration} min ({goalPercent}&nbsp;%)
                    {meetsGoalCoverage && <CheckCircle className="ml-1 inline h-3 w-3" />}
                  </span>
                </div>
                <div className="relative h-2 w-full rounded-full bg-gray-200">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${meetsGoalCoverage ? 'bg-green-400' : 'bg-orange-400'}`}
                    style={{ width: `${Math.min(goalPercent, 100)}%` }}
                  />
                  {/* 25% threshold marker */}
                  <div
                    className="absolute top-0 h-2 w-px bg-gray-500"
                    style={{ left: `${GOAL_MIN_PERCENT}%` }}
                    title={t('trainings.formGoalThreshold', { pct: GOAL_MIN_PERCENT })}
                  />
                </div>
                {!meetsGoalCoverage && requiredGoalDuration > 0 && (
                  <p className="mt-1 text-xs text-orange-500">
                    {t('trainings.formGoalNeeded', {
                      min: requiredGoalDuration,
                      pct: GOAL_MIN_PERCENT,
                    })}
                  </p>
                )}
              </div>
            )}

            {durationMismatch && (
              <div className="mb-3 flex items-center gap-2 rounded-lg bg-yellow-50 px-3 py-2 text-sm text-yellow-700">
                <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                {partsSum > totalDuration
                  ? t('trainings.formPartsExceed', { sum: partsSum, total: totalDuration })
                  : t('trainings.formPartsLow', {
                      sum: partsSum,
                      pct: Math.round((partsSum / totalDuration) * 100),
                      minPct: minPartsDurationPercent,
                      minSum: minPartsSum,
                    })}
              </div>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver}
              onDragStart={handleDragStart}
            >
              <SelectedActivitiesTrainingPanel />

              {fields.length === 0 ? (
                <p className="py-2 text-sm text-gray-400">{t('trainings.noPartsYet')}</p>
              ) : (
                <SortableContext
                  items={fields.map((f) => f.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2">
                    {fields.map((field, index) => (
                      <Fragment key={field.id}>
                        <SortablePartRow
                          id={field.id}
                          index={index}
                          register={register}
                          errors={errors}
                          onRemove={() => remove(index)}
                          control={control}
                          allActivities={allActivities}
                          setValue={setValue}
                          showImages={showImages}
                          showAllImages={showAllImages}
                          onDrawActivity={handleStartDrawActivity}
                          onViewActivity={setDetailActivityId}
                          onEditActivity={setEditActivityId}
                          dropHighlight={dragOverPartId === field.id}
                          newActivityDefaults={newActivityDefaults}
                        />
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => insert(index + 1, newPart(index + 2))}
                          >
                            <Plus className="h-4 w-4" />
                            {t('trainings.formAddPart')}
                          </Button>
                        </div>
                      </Fragment>
                    ))}
                  </div>
                </SortableContext>
              )}

              <DragOverlay>
                {draggingSelectedActivity && (
                  <div className="rounded-lg border border-sky-300 bg-white px-3 py-2 shadow-lg text-sm font-medium text-gray-900 max-w-[250px] truncate">
                    {draggingSelectedActivity.name}
                  </div>
                )}
              </DragOverlay>
            </DndContext>
          </CardContent>
        </Card>

        {/* Videos */}
        {isEdit ? (
          <VideosSection ownerKind="trainings" ownerId={Number(id)} />
        ) : (
          <Card>
            <CardContent className="py-4">
              <p className="text-sm font-medium text-gray-700">{t('videos.title')}</p>
              <p className="mt-1 text-sm text-gray-400">{t('videos.afterSave')}</p>
            </CardContent>
          </Card>
        )}

        <div className="pb-8" />
      </form>

      <Modal
        isOpen={!!fillDefaults}
        onClose={() => setFillDefaults(null)}
        title={t('trainings.fillDefaultsTitle')}
        maxWidth="sm"
      >
        <p className="mb-3 text-sm text-gray-600">{t('trainings.fillDefaultsMsg')}</p>
        <ul className="mb-4 space-y-1">
          {fillDefaults?.map((item) => (
            <li key={item.key} className="flex items-center gap-2 text-sm text-gray-700">
              <span className="text-sky-500">•</span>
              {item.label}
            </li>
          ))}
        </ul>
        <p className="mb-4 text-sm text-gray-600">{t('trainings.fillDefaultsConfirm')}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setFillDefaults(null)}>
            {t('common.no')}
          </Button>
          <Button size="sm" onClick={handleConfirmFillDefaults} loading={mutation.isPending}>
            {t('trainings.fillDefaultsBtn')}
          </Button>
        </div>
      </Modal>

      <ActivityDetailModal
        activityId={detailActivityId}
        onClose={() => setDetailActivityId(null)}
      />

      <ActivityEditModal
        activityId={editActivityId}
        onClose={() => setEditActivityId(null)}
        onSaved={async (savedId) => {
          const editedId = editActivityId
          setEditActivityId(null)
          const refetch = queryClient.refetchQueries({ queryKey: ['activities'] })
          if (editedId != null && savedId !== editedId) {
            // A foreign activity was saved as the caller's own copy: point this training at the copy.
            toast.success(t('activities.savedAsCopy'))
            await refetch
            getValues('trainingParts').forEach((p, pi) =>
              (p.trainingGroups ?? []).forEach((g, gi) => {
                if (g.activityId === editedId)
                  setValue(`trainingParts.${pi}.trainingGroups.${gi}.activityId`, savedId, {
                    shouldDirty: true,
                  })
              })
            )
          }
          if (autoGoals) {
            // Delay to let activities refetch, then recalculate goals
            setTimeout(() => applyGoals(computeTopGoals()), 500)
          } else {
            setSuggestedGoalIds([])
          }
        }}
      />

      <ValidationResultModal result={validationResult} onClose={() => setValidationResult(null)} />

      {isEdit && existingTraining && (
        <ScheduleTrainingModal
          training={existingTraining}
          isOpen={scheduleOpen}
          onClose={() => setScheduleOpen(false)}
        />
      )}

      <SaveAsTemplateModal
        isOpen={saveTemplateOpen}
        onClose={() => setSaveTemplateOpen(false)}
        defaultName={getValues('name')}
        parts={getValues('trainingParts').map((p) => ({
          name: p.name,
          description: p.description,
          duration: Number(p.duration) || 0,
          activityIds: (p.trainingGroups ?? [])
            .map((g) => g.activityId)
            .filter((a): a is number => a != null),
        }))}
      />

      <TemplatePickerModal
        isOpen={insertTemplateOpen}
        onClose={() => setInsertTemplateOpen(false)}
        title={t('trainingTemplates.insertFromTemplate')}
        withPosition
        onPick={(tpl, position) => {
          setInsertTemplateOpen(false)
          replace(insertTemplateParts(getValues('trainingParts'), tpl, position))
        }}
      />

      {isEdit && previewOpen && (
        <TrainingDetailModal trainingId={Number(id)} onClose={() => setPreviewOpen(false)} />
      )}

      <PdfOptionsModal
        isOpen={showPdfOptions}
        onClose={() => setShowPdfOptions(false)}
        onConfirm={handleDownloadPdf}
        loading={downloadingPdf}
      />

      <SafeDeleteModal
        isOpen={deleteOpen}
        title={t('trainings.deleteTitle')}
        itemLabel={existingTraining?.name ?? ''}
        isUsageLoading={deleteUsageLoading}
        blocked={!!deleteUsage && deleteUsage.pastAppointments > 0}
        blockedReason={
          deleteUsage
            ? t('trainings.deleteBlockedReason', {
                count: deleteUsage.pastAppointments,
                noun:
                  deleteUsage.pastAppointments === 1
                    ? t('trainings.deletePastEvent')
                    : t('trainings.deletePastEvents'),
              })
            : undefined
        }
        warning={
          deleteUsage && deleteUsage.pastAppointments === 0 && deleteUsage.futureAppointments > 0
            ? t('trainings.deleteWarning', {
                count: deleteUsage.futureAppointments,
                noun:
                  deleteUsage.futureAppointments === 1
                    ? t('trainings.deleteFutureEvent')
                    : t('trainings.deleteFutureEvents'),
              })
            : undefined
        }
        isDeleting={deleteMutation.isPending}
        serverError={deleteError}
        onClose={() => {
          setDeleteOpen(false)
          setDeleteError(null)
        }}
        onConfirm={() => deleteMutation.mutate()}
      />

      {drawingOpen && (
        <DrawingModal
          onSave={handleDrawingSaved}
          onClose={() => {
            setDrawingOpen(false)
            setDrawingTarget(null)
          }}
        />
      )}

      {pendingDrawing && (
        <ActivityNameModal
          activities={allActivities}
          drawingData={pendingDrawing}
          queryClient={queryClient}
          newActivityDefaults={newActivityDefaults}
          onCreated={handleActivityCreated}
          onClose={() => {
            setPendingDrawing(null)
            setDrawingTarget(null)
          }}
        />
      )}

      <UnsavedChangesDialog
        isOpen={unsavedGuard.isBlocked}
        onConfirm={unsavedGuard.confirm}
        onCancel={unsavedGuard.cancel}
      />

      <SimilaritySaveModal
        isOpen={!!pendingSaveData}
        matches={tierAMatches}
        onConfirm={() => {
          const data = pendingSaveData
          setPendingSaveData(null)
          if (data) mutation.mutate(data)
        }}
        onCancel={() => setPendingSaveData(null)}
      />

      {compareOpen &&
        (() => {
          const values = getValues()
          const findSkill = (skillId: number | null | undefined): SkillDto | undefined => {
            const entry =
              skillId != null ? allSkills?.find((s) => s.skillId === skillId) : undefined
            return entry
              ? {
                  id: entry.skillId,
                  name: entry.skillName,
                  skillCategoryId: entry.categoryId,
                  skillCategoryName: entry.categoryName,
                }
              : undefined
          }
          const findTag = (tagId: number): TagDto | undefined =>
            allTags?.find((tg) => tg.id === tagId)
          const draft: TrainingDto = {
            ...(existingTraining ?? ({} as TrainingDto)),
            id: 0,
            name: values.name || '',
            duration: Number(values.duration) || 0,
            personsMin: values.personsMin !== '' ? Number(values.personsMin) : undefined,
            personsMax: values.personsMax !== '' ? Number(values.personsMax) : undefined,
            environment: values.environment,
            isDraft: true,
            trainingGoalSkill1: findSkill(values.trainingGoalSkill1Id),
            trainingGoalSkill2: findSkill(values.trainingGoalSkill2Id),
            trainingGoalSkill3: findSkill(values.trainingGoalSkill3Id),
            noSpecificGoal: values.noSpecificGoal ?? false,
            trainingTags: (values.trainingTagIds ?? []).map((tagId) => ({
              id: 0,
              tagId,
              tag: findTag(tagId),
            })),
            trainingAgeGroups: (values.trainingAgeGroupIds ?? [])
              .map((agId) => allAgeGroups?.find((ag) => ag.id === agId))
              .filter((ag): ag is NonNullable<typeof ag> => !!ag),
            trainingParts: (values.trainingParts ?? []).map((p, i) => ({
              id: p.id > 0 ? p.id : 0,
              name: p.name ?? '',
              description: p.description ?? '',
              duration: Number(p.duration) || 0,
              order: i + 1,
              trainingGroups: (p.trainingGroups ?? []).map((g) => ({
                id: g.id > 0 ? g.id : 0,
                activity:
                  g.activityId != null
                    ? allActivities.find((a) => a.id === g.activityId)
                    : undefined,
              })) as TrainingGroupDto[],
            })) as TrainingPartDto[],
          } as TrainingDto
          return (
            <TrainingCompareModal
              trainingIds={similarMatches.map((m) => m.id)}
              draftTraining={draft}
              draftLabel={isEdit ? t('trainings.draftEditLabel') : t('trainings.draftNewLabel')}
              onClose={() => setCompareOpen(false)}
              onDeleted={(deletedId) => {
                setSimilarMatches((prev) => {
                  const next = prev.filter((m) => m.id !== deletedId)
                  // No duplicates left → close the comparison; nothing to compare the draft against.
                  if (next.length === 0) setCompareOpen(false)
                  return next
                })
                // The deleted training's per-id cache entry is now stale.
                queryClient.invalidateQueries({ queryKey: ['training', deletedId] })
              }}
            />
          )
        })()}

      <TrainingHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
