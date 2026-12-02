import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { HideForGuest } from '../../components/shared/HideForGuest'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Plus,
  Clock,
  Users,
  Pencil,
  CalendarPlus,
  FileDown,
  RefreshCw,
  Eye,
  Search,
  X,
  ChevronDown,
  LayoutGrid,
  List,
  ArrowUpDown,
  Tags,
  GitCompare,
  Trash2,
  UserCheck,
  Sparkles,
  LayoutTemplate,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../components/shared/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { LoadingSpinner } from '../../components/shared/LoadingSpinner'
import { EmptyState } from '../../components/shared/EmptyState'
import { Modal } from '../../components/shared/Modal'
import { PdfOptionsModal } from '../../components/shared/PdfOptionsModal'
import type { PdfOptions } from '../../components/shared/PdfOptionsModal'
import { SafeDeleteModal } from '../../components/shared/SafeDeleteModal'
import { SkillCategoryCheckboxList } from '../../components/shared/SkillCategoryCheckboxList'
import { SkillColorStripes } from '../../components/shared/SkillColorStripes'
import { AuthorChip, CardIconButton } from '../../components/shared/CardParts'
import { ScheduleTrainingModal } from './ScheduleTrainingModal'
import { TemplatePickerModal } from './TemplatePickerModal'
import { TrainingDetailModal } from './TrainingDetailModal'
import { TrainingCompareModal } from './TrainingCompareModal'
import { trainingsApi } from '../../api/trainings.api'
import { ageGroupsApi, aiApi, playerSkillsApi } from '../../api/index'
import { useAuthStore } from '../../store/authStore'
import type { TrainingDto, SkillCatalogEntryDto } from '../../types/domain.types'

// ── Sort options ──────────────────────────────────────────────────────────────

import { sortTrainings, type SortKey } from './sortTrainings'

// ── Main page ─────────────────────────────────────────────────────────────────

type StatusFilter = 'all' | 'draft' | 'complete'

export function TrainingsPage() {
  const { t } = useTranslation()

  const sortOptions: { value: SortKey; label: string }[] = [
    { value: 'name-asc', label: t('trainings.sortNameAsc') },
    { value: 'name-desc', label: t('trainings.sortNameDesc') },
    { value: 'duration-asc', label: t('trainings.sortDurationAsc') },
    { value: 'duration-desc', label: t('trainings.sortDurationDesc') },
  ]

  const { isAdmin, isCoach, user, activeClubId } = useAuthStore()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  // AI generator entry is shown only when AI is enabled for the club and a
  // credential resolves for this user (own key or a club/global default).
  const { data: aiStatus } = useQuery({
    queryKey: ['ai-status', activeClubId],
    queryFn: () => aiApi.getStatus(activeClubId),
    enabled: isCoach && activeClubId != null,
  })

  const [scheduleTarget, setScheduleTarget] = useState<TrainingDto | null>(null)
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [pdfTarget, setPdfTarget] = useState<TrainingDto | null>(null)
  const [validateAllResult, setValidateAllResult] = useState<{
    total: number
    validCount: number
    draftCount: number
  } | null>(null)
  const [detailTrainingId, setDetailTrainingId] = useState<number | null>(null)
  const [compareSelected, setCompareSelected] = useState<Set<number>>(new Set())
  const [compareOpen, setCompareOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<TrainingDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const toggleCompare = useCallback((id: number) => {
    setCompareSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  // Filters & view
  const [searchText, setSearchText] = useState('')
  const [selectedGoalIds, setSelectedGoalIds] = useState<number[]>([])
  const [selectedAgeGroupIds, setSelectedAgeGroupIds] = useState<number[]>([])
  const [selectedSkillIds, setSelectedSkillIds] = useState<number[]>([])
  const [selectedAuthor, setSelectedAuthor] = useState('')
  const [individualOnly, setIndividualOnly] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('name-asc')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const groupBySkill = searchParams.get('group') === 'skill'
  const setGroupBySkill = (value: boolean) => {
    if (value) searchParams.set('group', 'skill')
    else searchParams.delete('group')
    setSearchParams(searchParams, { replace: true })
  }

  // Status filter from URL
  const statusFilter = (searchParams.get('status') as StatusFilter) || 'all'
  const setStatusFilter = (value: StatusFilter) => {
    if (value === 'all') {
      searchParams.delete('status')
    } else {
      searchParams.set('status', value)
    }
    setSearchParams(searchParams, { replace: true })
  }
  const [goalDropdownOpen, setGoalDropdownOpen] = useState(false)
  const [ageGroupDropdownOpen, setAgeGroupDropdownOpen] = useState(false)
  const [skillDropdownOpen, setSkillDropdownOpen] = useState(false)
  const goalDropdownRef = useRef<HTMLDivElement>(null)
  const ageGroupDropdownRef = useRef<HTMLDivElement>(null)
  const skillDropdownRef = useRef<HTMLDivElement>(null)

  const { data: trainings, isLoading } = useQuery({
    queryKey: ['trainings'],
    queryFn: () => trainingsApi.getAll(),
  })

  const { data: deleteUsage, isLoading: deleteUsageLoading } = useQuery({
    queryKey: ['training-usage', deleteTarget?.id],
    queryFn: () => trainingsApi.getUsage(deleteTarget!.id),
    enabled: deleteTarget != null,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => trainingsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setDeleteTarget(null)
      setDeleteError(null)
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      setDeleteError(e?.response?.data?.message ?? e?.message ?? t('trainings.deleteFailed'))
    },
  })

  const copyMutation = useMutation({
    mutationFn: (training: TrainingDto) => {
      const clone: Partial<TrainingDto> = {
        ...training,
        id: 0,
        name: `${training.name} - ${t('trainings.copySuffix')}`,
        isDraft: true,
        validationErrors: undefined,
        createdByUserId: undefined,
        createdByUserName: undefined,
        trainingParts: (training.trainingParts ?? []).map((p) => ({
          ...p,
          id: 0,
          trainingGroups: (p.trainingGroups ?? []).map((g) => ({ ...g, id: 0 })),
        })),
      }
      return trainingsApi.create(clone)
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      setDetailTrainingId(null)
      if (created?.id) navigate(`/trainings/${created.id}/edit`)
    },
  })

  // Cílové dovednosti (#163) — nahrazuje dřívější goal-tag filtr/group-by. Obecný filtr
  // "Dovednosti" (selectedSkillIds, #171) je samostatný, jiný koncept (všechny odvozené dovednosti).
  const { data: goalSkills } = useQuery({
    queryKey: ['skillCatalog'],
    queryFn: playerSkillsApi.getCatalog,
  })

  const { data: allAgeGroups } = useQuery({
    queryKey: ['ageGroups'],
    queryFn: () => ageGroupsApi.getAll(),
  })

  const { data: allSkills } = useQuery({
    queryKey: ['skillCatalog'],
    queryFn: playerSkillsApi.getCatalog,
  })

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (goalDropdownRef.current && !goalDropdownRef.current.contains(e.target as Node))
        setGoalDropdownOpen(false)
      if (ageGroupDropdownRef.current && !ageGroupDropdownRef.current.contains(e.target as Node))
        setAgeGroupDropdownOpen(false)
      if (skillDropdownRef.current && !skillDropdownRef.current.contains(e.target as Node))
        setSkillDropdownOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // Unique authors
  const authors = useMemo(() => {
    if (!trainings) return []
    const names = trainings.map((t) => t.createdByUserName).filter(Boolean) as string[]
    return [...new Set(names)].sort()
  }, [trainings])

  // Filtering + sorting
  const filteredTrainings = useMemo(() => {
    if (!trainings) return []
    const q = searchText.toLowerCase().trim()
    const filtered = trainings.filter((t) => {
      if (q) {
        const nameMatch = t.name?.toLowerCase().includes(q)
        const descMatch = t.description?.toLowerCase().includes(q)
        const authorMatch = t.createdByUserName?.toLowerCase().includes(q)
        const activityMatch = t.trainingParts?.some((p) =>
          p.trainingGroups?.some((g) => g.activity?.name?.toLowerCase().includes(q))
        )
        const individualMatch = t.isIndividual && 'individuální'.includes(q)
        if (!nameMatch && !descMatch && !authorMatch && !activityMatch && !individualMatch)
          return false
      }
      if (!groupBySkill && selectedGoalIds.length > 0) {
        const trainingGoalSkillIds = [
          t.trainingGoalSkill1?.id,
          t.trainingGoalSkill2?.id,
          t.trainingGoalSkill3?.id,
        ].filter(Boolean) as number[]
        if (!selectedGoalIds.some((id) => trainingGoalSkillIds.includes(id))) return false
      }
      if (selectedAgeGroupIds.length > 0) {
        const trainingAgIds = t.trainingAgeGroups?.map((ag) => ag.id) ?? []
        if (!selectedAgeGroupIds.some((id) => trainingAgIds.includes(id))) return false
      }
      if (selectedSkillIds.length > 0) {
        const trainingSkillIds =
          t.trainingParts
            ?.flatMap((p) => p.trainingGroups ?? [])
            .flatMap((g) => g.activity?.activitySkills ?? [])
            .map((s) => s.skillId)
            .filter((id): id is number => id != null) ?? []
        if (!selectedSkillIds.some((id) => trainingSkillIds.includes(id))) return false
      }
      if (selectedAuthor && t.createdByUserName !== selectedAuthor) return false
      if (statusFilter === 'draft' && !t.isDraft) return false
      if (statusFilter === 'complete' && t.isDraft) return false
      if (individualOnly && !t.isIndividual) return false
      return true
    })
    return sortTrainings(filtered, sortKey)
  }, [
    trainings,
    searchText,
    selectedGoalIds,
    selectedAgeGroupIds,
    selectedSkillIds,
    selectedAuthor,
    individualOnly,
    sortKey,
    statusFilter,
    groupBySkill,
  ])

  const sortedGoalSkills = useMemo(
    () =>
      goalSkills
        ? [...goalSkills].sort((a, b) => (a.skillName || '').localeCompare(b.skillName || '', 'cs'))
        : [],
    [goalSkills]
  )

  const skillSections = useMemo(() => {
    if (!groupBySkill || !sortedGoalSkills.length)
      return [] as { skill: SkillCatalogEntryDto | null; trainings: TrainingDto[] }[]
    const hasSelection = selectedGoalIds.length > 0
    const visibleSkills = hasSelection
      ? sortedGoalSkills.filter((s) => selectedGoalIds.includes(s.skillId))
      : sortedGoalSkills
    const rawSections = visibleSkills.map((skill) => ({
      skill: skill as SkillCatalogEntryDto | null,
      trainings: filteredTrainings.filter((t) => {
        const ids = [
          t.trainingGoalSkill1?.id,
          t.trainingGoalSkill2?.id,
          t.trainingGoalSkill3?.id,
        ].filter(Boolean) as number[]
        return ids.includes(skill!.skillId)
      }),
    }))
    const sections = hasSelection ? rawSections : rawSections.filter((s) => s.trainings.length > 0)
    if (!hasSelection) {
      const noGoalTrainings = filteredTrainings.filter((t) => {
        const ids = [
          t.trainingGoalSkill1?.id,
          t.trainingGoalSkill2?.id,
          t.trainingGoalSkill3?.id,
        ].filter(Boolean)
        return ids.length === 0
      })
      if (noGoalTrainings.length > 0) {
        sections.push({ skill: null, trainings: noGoalTrainings })
      }
    }
    return sections
  }, [groupBySkill, sortedGoalSkills, selectedGoalIds, filteredTrainings])

  const validateAllMutation = useMutation({
    mutationFn: () => trainingsApi.validateAll(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['trainings'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setValidateAllResult(data)
    },
  })

  const handleDownloadPdf = useCallback(async (training: TrainingDto, options: PdfOptions) => {
    setDownloadingId(training.id)
    setPdfTarget(null)
    try {
      await trainingsApi.downloadPdf(training.id, training.name, options)
    } finally {
      setDownloadingId(null)
    }
  }, [])

  if (isLoading) return <LoadingSpinner />

  // Server-computed (own / unclaimed / same-club author); the `??` keeps a stale cache workable.
  // Any coach may open the editor; a non-author's save becomes their own copy (confirmed in the form).
  const canEdit = (t: TrainingDto) =>
    isCoach || (t.canEdit ?? (isAdmin || (!!user && t.createdByUserId === user.id)))
  const hasFilters =
    searchText ||
    selectedGoalIds.length > 0 ||
    selectedAgeGroupIds.length > 0 ||
    selectedSkillIds.length > 0 ||
    selectedAuthor ||
    individualOnly ||
    statusFilter !== 'all'
  const clearFilters = () => {
    setSearchText('')
    setSelectedGoalIds([])
    setSelectedAgeGroupIds([])
    setSelectedSkillIds([])
    setSelectedAuthor('')
    setIndividualOnly(false)
    setStatusFilter('all')
  }

  const renderCard = (training: TrainingDto, keyPrefix: string) => (
    <Card
      key={`${keyPrefix}${training.id}`}
      className={`group flex cursor-pointer flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg ${compareSelected.has(training.id) ? 'ring-2 ring-sky-400' : ''}`}
      onClick={() => setDetailTrainingId(training.id)}
    >
      <div
        className={`flex items-start gap-2 border-b px-2.5 py-1.5 ${training.isIndividual ? 'border-violet-100 bg-violet-50 text-violet-900' : 'border-sky-100 bg-sky-50 text-sky-900'}`}
      >
        <HideForGuest>
          <input
            type="checkbox"
            checked={compareSelected.has(training.id)}
            onChange={() => toggleCompare(training.id)}
            onClick={(e) => e.stopPropagation()}
            title={t('trainings.selectToCompare')}
            className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
          />
        </HideForGuest>
        <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug line-clamp-2">
          {training.name}
        </h3>
        {training.isIndividual && (
          <span title={t('trainings.individual')} className="mt-0.5 flex-shrink-0">
            <UserCheck className="h-4 w-4 text-violet-500" />
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 px-2.5 py-2">
        <div className="flex items-center gap-3 text-xs text-gray-500">
          {training.duration > 0 && (
            <span className="flex items-center gap-1 font-medium text-gray-700">
              <Clock className="h-3.5 w-3.5" />
              {training.duration} min
            </span>
          )}
          {training.personsMin != null && training.personsMin > 0 && (
            <span className="flex items-center gap-1" title={t('trainings.players')}>
              <Users className="h-3.5 w-3.5" />
              {training.personsMin}
              {training.personsMax ? `–${training.personsMax}` : '+'}
            </span>
          )}
          {training.createdByUserName && (
            <span className="ml-auto">
              <AuthorChip name={training.createdByUserName} compact />
            </span>
          )}
        </div>

        <SkillColorStripes
          skills={(training.trainingParts ?? [])
            .flatMap((p) => p.trainingGroups ?? [])
            .flatMap((g) => g.activity?.activitySkills ?? [])
            .filter((s) => s.skillId != null)
            .map((s) => ({
              skillId: s.skillId!,
              skillName: s.skillName ?? '',
              skillCategoryId: s.skillCategoryId ?? 0,
            }))}
          catalog={allSkills}
          goalSkillIds={[
            training.trainingGoalSkill1?.id,
            training.trainingGoalSkill2?.id,
            training.trainingGoalSkill3?.id,
          ].filter((id): id is number => id != null)}
        />

        <div className="mt-auto flex items-center gap-1">
          <span
            title={training.isDraft ? t('trainings.statusDraft') : t('trainings.statusComplete')}
            className="flex min-w-0 flex-1 items-center gap-1 truncate text-[11px] text-gray-400"
          >
            <span
              className={`h-2 w-2 rounded-full ${training.isDraft ? 'bg-amber-300' : 'bg-emerald-300'}`}
            />
            {training.isDraft && t('trainings.statusDraft')}
          </span>
          <CardIconButton
            title={t('common.detail')}
            onClick={() => setDetailTrainingId(training.id)}
          >
            <Eye className="h-3.5 w-3.5" />
          </CardIconButton>
          {canEdit(training) && (
            <CardIconButton
              title={t('common.edit')}
              onClick={() => navigate(`/trainings/${training.id}/edit`)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </CardIconButton>
          )}
          <HideForGuest>
            <CardIconButton
              title={t('trainings.schedule')}
              onClick={() => setScheduleTarget(training)}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
            </CardIconButton>
          </HideForGuest>
          <HideForGuest>
            <CardIconButton
              title="PDF"
              disabled={downloadingId === training.id}
              onClick={() => setPdfTarget(training)}
            >
              <FileDown className="h-3.5 w-3.5" />
            </CardIconButton>
          </HideForGuest>
          {isAdmin && (
            <CardIconButton
              tone="danger"
              title={t('common.delete')}
              onClick={() => {
                setDeleteError(null)
                setDeleteTarget(training)
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </CardIconButton>
          )}
        </div>
      </div>
    </Card>
  )

  const renderListRow = (training: TrainingDto, keyPrefix: string) => (
    <tr
      key={`${keyPrefix}${training.id}`}
      className={`cursor-pointer ${compareSelected.has(training.id) ? 'bg-sky-50 hover:bg-sky-100' : 'hover:bg-gray-50'}`}
      onClick={() => setDetailTrainingId(training.id)}
    >
      <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
        <HideForGuest>
          <input
            type="checkbox"
            checked={compareSelected.has(training.id)}
            onChange={() => toggleCompare(training.id)}
            title={t('trainings.selectToCompare')}
            className="h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
          />
        </HideForGuest>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-1.5">
          {training.isIndividual && (
            <span title={t('trainings.individual')}>
              <UserCheck className="h-3.5 w-3.5 text-sky-500" />
            </span>
          )}
          <span
            title={training.isDraft ? t('trainings.statusDraft') : t('trainings.statusComplete')}
            className={`inline-block h-2.5 w-2.5 rounded-full ${training.isDraft ? 'bg-yellow-400' : 'bg-green-400'}`}
          />
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="font-medium text-gray-900">{training.name}</div>
        {training.description && (
          <div className="text-xs text-gray-400 line-clamp-1">{training.description}</div>
        )}
      </td>
      <td className="px-3 py-2 text-gray-600 hidden sm:table-cell">
        {training.duration > 0 ? `${training.duration} min` : '–'}
      </td>
      <td className="px-3 py-2 text-gray-600 hidden md:table-cell">
        {training.personsMin
          ? `${training.personsMin}${training.personsMax ? `–${training.personsMax}` : '+'}`
          : '–'}
      </td>
      <td className="px-3 py-2 text-gray-500 hidden lg:table-cell">
        {training.createdByUserName || '–'}
      </td>
      <td className="px-3 py-2 text-right">
        <div className="flex justify-end gap-1">
          {canEdit(training) && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                navigate(`/trainings/${training.id}/edit`)
              }}
              className="rounded p-1 text-gray-400 hover:bg-sky-50 hover:text-sky-600"
              title={t('common.edit')}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          <HideForGuest>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setScheduleTarget(training)
              }}
              className="rounded p-1 text-gray-400 hover:bg-sky-50 hover:text-sky-600"
              title={t('trainings.schedule')}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
            </button>
          </HideForGuest>
          <HideForGuest>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setPdfTarget(training)
              }}
              className="rounded p-1 text-gray-400 hover:bg-sky-50 hover:text-sky-600"
              title="PDF"
            >
              <FileDown className="h-3.5 w-3.5" />
            </button>
          </HideForGuest>
          {isAdmin && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setDeleteError(null)
                setDeleteTarget(training)
              }}
              className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
              title={t('common.delete')}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </td>
    </tr>
  )

  const listTableHeader = (
    <thead className="border-b border-gray-200 bg-gray-50">
      <tr>
        <th className="px-3 py-2 text-left font-medium text-gray-600 w-5"></th>
        <th className="px-3 py-2 text-left font-medium text-gray-600 w-5"></th>
        <th className="px-3 py-2 text-left font-medium text-gray-600">{t('trainings.colName')}</th>
        <th className="px-3 py-2 text-left font-medium text-gray-600 hidden sm:table-cell">
          {t('trainings.colDuration')}
        </th>
        <th className="px-3 py-2 text-left font-medium text-gray-600 hidden md:table-cell">
          {t('trainings.colPlayers')}
        </th>
        <th className="px-3 py-2 text-left font-medium text-gray-600 hidden lg:table-cell">
          {t('trainings.colAuthor')}
        </th>
        <th className="px-3 py-2 text-right font-medium text-gray-600">
          {t('trainings.colActions')}
        </th>
      </tr>
    </thead>
  )

  return (
    <div>
      <PageHeader
        title={t('trainings.title')}
        description={t('trainings.description')}
        action={
          <div className="flex flex-wrap justify-start gap-2 sm:justify-end [&_button]:whitespace-nowrap">
            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                loading={validateAllMutation.isPending}
                onClick={() => validateAllMutation.mutate()}
              >
                <RefreshCw className="h-4 w-4" />
                {t('trainings.checkAll')}
              </Button>
            )}
            <HideForGuest>
              <Button
                size="sm"
                variant="outline"
                disabled={compareSelected.size < 2}
                onClick={() => setCompareOpen(true)}
                title={compareSelected.size < 2 ? t('trainings.compareTip') : undefined}
              >
                <GitCompare className="h-4 w-4" />
                {t('trainings.compare')}
                {compareSelected.size > 0 ? ` (${compareSelected.size})` : ''}
              </Button>
            </HideForGuest>
            {isCoach && aiStatus?.enabled && aiStatus.hasCredential && (
              <Button size="sm" variant="outline" onClick={() => navigate('/trainings/generate')}>
                <Sparkles className="h-4 w-4" />
                {t('ai.generator.button')}
              </Button>
            )}
            {isCoach && (
              <Button size="sm" variant="outline" onClick={() => setTemplatePickerOpen(true)}>
                <LayoutTemplate className="h-4 w-4" />
                {t('trainingTemplates.newFromTemplate')}
              </Button>
            )}
            {isCoach && (
              <HideForGuest>
                <Button size="sm" onClick={() => navigate('/trainings/new')}>
                  <Plus className="h-4 w-4" />
                  {t('trainings.newTraining')}
                </Button>
              </HideForGuest>
            )}
          </div>
        }
      />

      {/* Filters row */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder={t('trainings.searchPlaceholder')}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-8 text-sm focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
          />
          {searchText && (
            <button
              onClick={() => setSearchText('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Goal filter — cílové dovednosti (#163) */}
        {goalSkills && goalSkills.length > 0 && (
          <div ref={goalDropdownRef} className="relative min-w-[180px]">
            <button
              onClick={() => {
                setGoalDropdownOpen(!goalDropdownOpen)
                setAgeGroupDropdownOpen(false)
              }}
              className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              <span className="truncate">
                {selectedGoalIds.length === 0
                  ? t('trainings.filterGoal')
                  : `${t('trainings.filterGoal')} (${selectedGoalIds.length})`}
              </span>
              <ChevronDown className="ml-2 h-4 w-4 flex-shrink-0 text-gray-400" />
            </button>
            {goalDropdownOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                {selectedGoalIds.length > 0 && (
                  <button
                    onClick={() => setSelectedGoalIds([])}
                    className="w-full border-b border-gray-100 px-3 py-1.5 text-left text-xs text-sky-600 hover:bg-sky-50"
                  >
                    {t('trainings.clearSelection')}
                  </button>
                )}
                <SkillCategoryCheckboxList
                  skills={goalSkills}
                  selectedIds={selectedGoalIds}
                  onChange={setSelectedGoalIds}
                />
              </div>
            )}
          </div>
        )}

        {/* Age group filter */}
        {allAgeGroups && allAgeGroups.length > 0 && (
          <div ref={ageGroupDropdownRef} className="relative min-w-[180px]">
            <button
              onClick={() => {
                setAgeGroupDropdownOpen(!ageGroupDropdownOpen)
                setGoalDropdownOpen(false)
              }}
              className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              <span className="truncate">
                {selectedAgeGroupIds.length === 0
                  ? t('trainings.filterAgeGroup')
                  : `${t('trainings.filterAgeGroupShort')} (${selectedAgeGroupIds.length})`}
              </span>
              <ChevronDown className="ml-2 h-4 w-4 flex-shrink-0 text-gray-400" />
            </button>
            {ageGroupDropdownOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                {selectedAgeGroupIds.length > 0 && (
                  <button
                    onClick={() => setSelectedAgeGroupIds([])}
                    className="w-full border-b border-gray-100 px-3 py-1.5 text-left text-xs text-sky-600 hover:bg-sky-50"
                  >
                    {t('trainings.clearSelection')}
                  </button>
                )}
                {allAgeGroups.map((ag) => {
                  const selected = selectedAgeGroupIds.includes(ag.id)
                  return (
                    <label
                      key={ag.id}
                      className="flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() =>
                          setSelectedAgeGroupIds((prev) =>
                            selected ? prev.filter((id) => id !== ag.id) : [...prev, ag.id]
                          )
                        }
                        className="rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                      />
                      <span className="text-sm">{ag.name}</span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Skill filter (#171) */}
        {allSkills && allSkills.length > 0 && (
          <div ref={skillDropdownRef} className="relative min-w-[180px]">
            <button
              onClick={() => {
                setSkillDropdownOpen(!skillDropdownOpen)
                setGoalDropdownOpen(false)
                setAgeGroupDropdownOpen(false)
              }}
              className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              <span className="truncate">
                {selectedSkillIds.length === 0
                  ? t('activities.skillFilter')
                  : t('activities.skillCount', { count: selectedSkillIds.length })}
              </span>
              <ChevronDown className="ml-2 h-4 w-4 flex-shrink-0 text-gray-400" />
            </button>
            {skillDropdownOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                {selectedSkillIds.length > 0 && (
                  <button
                    onClick={() => setSelectedSkillIds([])}
                    className="w-full border-b border-gray-100 px-3 py-1.5 text-left text-xs text-sky-600 hover:bg-sky-50"
                  >
                    {t('trainings.clearSelection')}
                  </button>
                )}
                <SkillCategoryCheckboxList
                  skills={allSkills}
                  selectedIds={selectedSkillIds}
                  onChange={setSelectedSkillIds}
                />
              </div>
            )}
          </div>
        )}

        {/* Author filter */}
        {authors.length > 0 && (
          <select
            value={selectedAuthor}
            onChange={(e) => setSelectedAuthor(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
          >
            <option value="">{t('trainings.filterAuthor')}</option>
            {authors.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}

        {/* Status filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
        >
          <option value="all">{t('trainings.filterStatus')}</option>
          <option value="complete">{t('trainings.filterStatusComplete')}</option>
          <option value="draft">{t('trainings.filterStatusDraft')}</option>
        </select>

        {/* Individual filter */}
        <button
          type="button"
          onClick={() => setIndividualOnly((v) => !v)}
          className={`rounded-lg border px-3 py-2 text-sm transition-colors ${
            individualOnly
              ? 'border-sky-500 bg-sky-500 text-white'
              : 'border-gray-300 bg-white text-gray-700 hover:border-sky-300'
          }`}
        >
          {t('trainings.filterIndividual')}
        </button>

        {/* Sort */}
        <div className="flex items-center gap-1">
          <ArrowUpDown className="h-4 w-4 text-gray-400" />
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
          >
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {/* View toggle + clear */}
        <div className="flex items-center gap-1 ml-auto">
          {hasFilters && (
            <button onClick={clearFilters} className="mr-2 text-xs text-sky-600 hover:text-sky-800">
              {t('trainings.clearFilters')}
            </button>
          )}
          <button
            onClick={() => setViewMode('grid')}
            className={`rounded p-1.5 ${viewMode === 'grid' ? 'bg-sky-100 text-sky-700' : 'text-gray-400 hover:bg-gray-100'}`}
            title="Karty"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`rounded p-1.5 ${viewMode === 'list' ? 'bg-sky-100 text-sky-700' : 'text-gray-400 hover:bg-gray-100'}`}
            title="Seznam"
          >
            <List className="h-4 w-4" />
          </button>
          <span className="mx-1 h-4 w-px bg-gray-300" />
          <button
            onClick={() => setGroupBySkill(!groupBySkill)}
            className={`rounded p-1.5 ${groupBySkill ? 'bg-sky-100 text-sky-700' : 'text-gray-400 hover:bg-gray-100'}`}
            title={t('trainings.groupByGoal')}
          >
            <Tags className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Skill switches (by-goal-skill view, #163) */}
      {groupBySkill && sortedGoalSkills.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
          <span className="mr-1 text-xs font-medium text-gray-500">
            {t('trainings.groupGoalLabel')}
          </span>
          {sortedGoalSkills.map((skill) => {
            const active = selectedGoalIds.includes(skill.skillId)
            return (
              <button
                key={skill.skillId}
                type="button"
                onClick={() =>
                  setSelectedGoalIds((prev) =>
                    active ? prev.filter((id) => id !== skill.skillId) : [...prev, skill.skillId]
                  )
                }
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? 'border-sky-500 bg-sky-500 text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-sky-300 hover:bg-sky-50'
                }`}
              >
                {skill.skillName}
              </button>
            )
          })}
          {selectedGoalIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedGoalIds([])}
              className="ml-auto text-xs text-sky-600 hover:text-sky-800"
            >
              {t('trainings.clearSelection')}
            </button>
          )}
        </div>
      )}

      {groupBySkill ? (
        skillSections.length === 0 ? (
          <EmptyState
            title={hasFilters ? t('trainings.noResults') : t('trainings.noTrainings')}
            description={hasFilters ? t('trainings.noResultsDesc') : t('trainings.noTrainingsDesc')}
            action={
              hasFilters ? (
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  {t('trainings.clearFilters')}
                </Button>
              ) : isCoach ? (
                <HideForGuest>
                  <Button size="sm" onClick={() => navigate('/trainings/new')}>
                    <Plus className="h-4 w-4" />
                    {t('trainings.createFirst')}
                  </Button>
                </HideForGuest>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-8">
            {skillSections.map((section) => {
              const { skill, trainings: sectionTrainings } = section
              const sectionKey = skill?.skillId ?? 'no-goal'
              const keyPrefix = `goal-${sectionKey}-`
              return (
                <section key={sectionKey}>
                  <div className="mb-3 flex items-center gap-2 border-b border-gray-200 pb-2">
                    <h2 className="text-base font-semibold text-gray-800">
                      {skill?.skillName ?? t('trainings.noGoalGroup')}
                    </h2>
                    <span className="text-sm text-gray-400">({sectionTrainings.length})</span>
                  </div>
                  {sectionTrainings.length === 0 ? (
                    <div className="text-sm italic text-gray-400">
                      {t('trainings.noGroupTrainings')}
                    </div>
                  ) : viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-[repeat(auto-fill,14rem)] min-[420px]:justify-center sm:justify-start">
                      {sectionTrainings.map((training) => renderCard(training, keyPrefix))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-gray-200">
                      <table className="w-full text-sm">
                        {listTableHeader}
                        <tbody className="divide-y divide-gray-100">
                          {sectionTrainings.map((training) => renderListRow(training, keyPrefix))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        )
      ) : !filteredTrainings.length ? (
        <EmptyState
          title={hasFilters ? t('trainings.noResults') : t('trainings.noTrainings')}
          description={hasFilters ? t('trainings.noResultsDesc') : t('trainings.noTrainingsDesc')}
          action={
            hasFilters ? (
              <Button size="sm" variant="outline" onClick={clearFilters}>
                {t('trainings.clearFilters')}
              </Button>
            ) : isCoach ? (
              <HideForGuest>
                <Button size="sm" onClick={() => navigate('/trainings/new')}>
                  <Plus className="h-4 w-4" />
                  {t('trainings.createFirst')}
                </Button>
              </HideForGuest>
            ) : undefined
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-[repeat(auto-fill,14rem)] min-[420px]:justify-center sm:justify-start">
          {filteredTrainings.map((training) => renderCard(training, ''))}
        </div>
      ) : (
        /* List view */
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full text-sm">
            {listTableHeader}
            <tbody className="divide-y divide-gray-100">
              {filteredTrainings.map((training) => renderListRow(training, ''))}
            </tbody>
          </table>
        </div>
      )}

      <TrainingDetailModal
        trainingId={detailTrainingId}
        onClose={() => setDetailTrainingId(null)}
        onCopy={isCoach ? (training) => copyMutation.mutate(training) : undefined}
        copying={copyMutation.isPending}
      />

      {validateAllResult && (
        <Modal
          isOpen={true}
          onClose={() => setValidateAllResult(null)}
          title={t('trainings.validateAllResult')}
          maxWidth="sm"
        >
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">{t('trainings.validateTotal')}</span>
              <strong>{validateAllResult.total}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-green-600">{t('trainings.validateComplete')}</span>
              <strong className="text-green-700">{validateAllResult.validCount}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-yellow-600">{t('trainings.validateDraft')}</span>
              <strong className="text-yellow-700">{validateAllResult.draftCount}</strong>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button size="sm" onClick={() => setValidateAllResult(null)}>
              {t('common.close')}
            </Button>
          </div>
        </Modal>
      )}

      <TemplatePickerModal
        isOpen={templatePickerOpen}
        onClose={() => setTemplatePickerOpen(false)}
        title={t('trainingTemplates.newFromTemplate')}
        onPick={(tpl) => {
          setTemplatePickerOpen(false)
          navigate('/trainings/new', { state: { templateId: tpl.id } })
        }}
      />

      {scheduleTarget && (
        <ScheduleTrainingModal
          training={scheduleTarget}
          isOpen={true}
          onClose={() => setScheduleTarget(null)}
        />
      )}

      {pdfTarget && (
        <PdfOptionsModal
          isOpen={true}
          onClose={() => setPdfTarget(null)}
          onConfirm={(options) => handleDownloadPdf(pdfTarget, options)}
          loading={downloadingId === pdfTarget.id}
        />
      )}

      <SafeDeleteModal
        isOpen={!!deleteTarget}
        title={t('trainings.deleteTitle')}
        itemLabel={deleteTarget?.name ?? ''}
        isUsageLoading={deleteUsageLoading}
        blocked={!!deleteUsage && deleteUsage.pastAppointments > 0}
        blockedReason={
          deleteUsage && deleteUsage.pastAppointments > 0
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
          setDeleteTarget(null)
          setDeleteError(null)
        }}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />

      {compareOpen && compareSelected.size >= 2 && (
        <TrainingCompareModal
          trainingIds={[...compareSelected]}
          onClose={() => setCompareOpen(false)}
          onDeleted={(id) =>
            setCompareSelected((prev) => {
              const next = new Set(prev)
              next.delete(id)
              return next
            })
          }
        />
      )}
    </div>
  )
}
