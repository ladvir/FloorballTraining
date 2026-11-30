using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FloorballTraining.Plugins.EFCoreSqlServer.Migrations
{
    /// <inheritdoc />
    /// <summary>
    /// Šestitýdenní program U15 „BOJUJEME ZA TÝM" (bojovnost, reakce po ztrátě, týmová pomoc,
    /// psychická odolnost): zásobník aktivit + 18 tréninků po 120 min (3× týdně, 21+ hráčů).
    /// Lookups (dovednosti, věk, vybavení, tagy) se dohledávají podle NÁZVU — ID se mezi dev a prod liší.
    /// Idempotentní: každá aktivita/trénink se vkládá jen pokud ještě neexistuje se stejným názvem a markerem.
    /// </summary>
    public partial class SeedBojovnostU15Program : Migration
    {
        private const string Marker = "seed:bojovnost-u15";

        private const string Ball = "Florbalky|Florbalové míčky";
        private const string BallCones = "Florbalky|Florbalové míčky|Kužely";
        private const string Game = "Florbalky|Florbalové míčky|Rozlišovací dresy|Florbalová branka|Kužely";

        private sealed record A(
            string Name, string Desc, int PMin, int PMax, int DMin, int DMax,
            int Intensity, int Difficulty, int W, int L, string Skills, string Equip, string Tags = "",
            int GMin = 0, int GMax = 0);

        private sealed record P(string Name, int Duration, string Activities, string Desc = "");

        private sealed record T(
            string Name, string Desc, string Goals, string Before, string After, P[] Parts);

        // ---------------------------------------------------------------- aktivity
        private static readonly A[] Activities =
        [
            // 1. Osobní souboj a získávání míčku
            new("Míček za každou cenu",
                "Dvojice proti sobě, jeden míček. Hráči začínají 3–4 m od míčku. Na signál oba vyrážejí a snaží se míček získat. Po získání ho musí udržet alespoň 5 s.\n\nDůraz: první krok, rychlost reakce, odvaha a vytrvalost.\n\nTip: Neoceňuj jen vítěze – pochval i hráče, který souboj prohrál, ale třikrát se pokusil míček získat.",
                2, 30, 5, 10, 2, 0, 5, 5, "Souboje|Výbušnost|Akcelerace|Odebírání míčku", Ball, "1 x 1"),
            new("Souboj u mantinelu",
                "Dva hráči v prostoru 3 × 3 m u mantinelu. Trenér vhodí míček k mantinelu nebo do rohu. Jeden se snaží míček získat, druhý mu v tom brání. Po zisku musí hráč vyvézt míček z vyznačeného prostoru.\n\nDůraz: práce nohou, postavení těla, krytí míčku a nevzdávání souboje. Dodržuj pravidla – žádné strkání ani sekání.",
                2, 30, 5, 10, 2, 1, 3, 3, "Souboje|Obratnost|Kontrola míčku|Odebírání míčku", Ball + "|Mantinely", "1 x 1"),
            new("Míček patří tomu, kdo ho chce víc",
                "Dvojice, jeden míček, prostor 5 × 5 m. Jeden hráč má míček a chrání ho, druhý ho musí získat. Po 20 s výměna rolí.\n\nBodování: bod za získání míčku, další bod za jeho udržení 5 s.",
                2, 30, 5, 10, 2, 0, 5, 5, "Souboje|Kontrola míčku|Odebírání míčku", BallCones, "1 x 1"),
            new("Ztracený míček",
                "Dva hráči stojí zády k sobě. Trenér vhodí míček do prostoru. Na signál se oba otočí, najdou míček a bojují o něj. Vítěz musí míček dovézt do určené (malé) branky.\n\nDůraz: orientace, reakce, první kroky a snaha nevzdat souboj.",
                2, 30, 5, 10, 2, 0, 10, 10, "Výbušnost|Souboje|Akcelerace", Ball + "|Florbalová branka", "1 x 1"),
            new("Dva proti jednomu o míček",
                "Tři hráči v prostoru 6 × 6 m. Jeden hráč s míčkem proti dvěma obráncům. Obránci spolupracují a snaží se získat míček. Po zisku se role okamžitě mění.\n\nDůraz: spolupráce, zdvojování, komunikace a ochota pomoci spoluhráči.",
                3, 30, 5, 10, 2, 1, 6, 6, "Odebírání míčku|Poziční hra|Kontrola míčku|Presink", BallCones, "2 x 1"),
            new("Vydrž co nejdéle",
                "Hráč s míčkem uvnitř čtverce 5 × 5 m. Jeden až dva soupeři se mu snaží míček odebrat. Úkolem je udržet míček co nejdéle. Po každém pokusu se střídají (intervaly 10–25 s).\n\nDůraz: bojovnost v držení míčku i při bránění.",
                2, 30, 5, 10, 2, 1, 5, 5, "Kontrola míčku|Souboje|Odebírání míčku", BallCones, "1 x 1"),

            // 2. Reakce po ztrátě
            new("Ztráta = okamžitý presink",
                "Hra 3 na 3 v prostoru 15 × 12 m. Kdo ztratí míček, musí okamžitě vyrazit zpět a pokusit se ho získat. Pokud hráč po ztrátě stojí, trenér hru zastaví. 4 série po 60 s.\n\nPravidlo: první tři sekundy po ztrátě jsou nejdůležitější.",
                6, 30, 8, 12, 2, 1, 12, 15, "Presink|Přechod útok/obrana|Odebírání míčku", Game, "3 x 3"),
            new("Z útoku do obrany",
                "Hra 3 na 2. Útočníci se snaží vstřelit gól. Po zisku míčku obránci okamžitě vyrážejí do protiútoku, útočníci musí okamžitě přepnout do obrany.\n\nDůraz: přepínání mezi činnostmi, reakce a zodpovědnost.",
                5, 30, 8, 15, 2, 1, 15, 20, "Přechod útok/obrana|Rozhodování|Presink", Game, "2 x 3"),
            new("Tři sekundy na záchranu",
                "Hra 4 na 4 (případně 3 na 3 na dvou plochách). Při ztrátě míčku má tým 3 s na jeho opětovné získání. Pokud se to povede, získává bonusový bod; pokud ne, soupeř pokračuje v útoku.\n\nVarianta (týden 2): 3 min hra / 1 min odpočinek, 3 série; zisk do 3 s = 2 body, správný návrat a zajištění = 1 bod.\n\nDůraz: okamžitá reakce celého týmu, nejen hráče, který míček ztratil.",
                6, 30, 10, 20, 2, 1, 15, 20, "Presink|Přechod útok/obrana|Poziční hra", Game, "4 x 4|Hra"),
            new("Zachraň situaci",
                "Jeden hráč má náskok 3–4 m a vede míček, druhý ho dohání. Po získání míčku musí obránce okamžitě založit útok. Hráči se střídají.\n\nDůraz: nevzdávat situaci, i když je soupeř napřed. Bezpečné odebírání zezadu – hůl na míček, ne na soupeře.",
                2, 30, 5, 12, 2, 1, 10, 20, "Rychlost|Akcelerace|Osobní obrana|Odebírání míčku", BallCones, "1 x 1"),

            // 3. Soutěžní hry
            new("Králové hřiště",
                "Hráči ve dvojicích nebo trojicích, hraje se 1 na 1 (později 2 na 2). Vítěz zůstává, poražený odchází a nastupuje další. Zápas trvá max. 30–40 s. Pro 21+ hráčů: dvě malé hrací plochy současně, každý hráč absolvuje min. tři souboje.\n\nBodování: za každé vítězství bod, na konci vyhlas nejlepšího bojovníka.\n\nPokyn: „Nezajímá mě, jestli vyhraješ každý souboj. Zajímá mě, jestli do něj skutečně jdeš.“",
                4, 30, 8, 30, 2, 0, 10, 12, "Souboje|Odebírání míčku|Kontrola míčku", Game, "1 x 1|Výzva"),
            new("Poslední míček",
                "Tým rozděl na dvě (nebo tři) družstva. Trenér vyhodí do prostoru jeden míček, všichni hráči mohou bojovat o jeho získání. Tým získá bod, pokud míček získá a udrží 5 s. Hraje se do 5 nebo 10 bodů.\n\nDůraz: ochota jít do souboje a spolupracovat.",
                8, 30, 8, 15, 2, 0, 15, 20, "Souboje|Poziční hra|Výbušnost", Game, "Výzva"),
            new("Hra o každý míček",
                "Hra 3 na 3 nebo 4 na 4. Na hřišti jsou připraveny tři míčky; jakmile jeden opustí hru, trenér okamžitě vhazuje další. Hra se nezastavuje, hráči musí neustále reagovat. 3 × 2 min.\n\nDůraz: aktivita, koncentrace, reakce a neustálý pohyb.",
                6, 30, 8, 20, 2, 1, 15, 20, "Výbušnost|Přechod útok/obrana|Vytrvalost|Souboje", Game, "3 x 3|4 x 4|Hra"),
            new("Hra bez odpočinku",
                "Hra 3 na 3 na malém prostoru. Po každé ztrátě míčku musí tým okamžitě přejít do obrany, hráči nesmějí zůstat stát. Po 45 s střídání.\n\nPozor na kvalitu pohybu a přiměřenou délku zatížení.",
                6, 30, 8, 15, 2, 1, 12, 15, "Přechod útok/obrana|Vytrvalost|Presink", Game, "3 x 3|Hra"),
            new("Souboj o dva míčky",
                "Dvě družstva po 3–4 hráčích, v prostoru jsou dva míčky. Tým musí získat oba a dopravit je do svého rohu, soupeř se snaží míčky získat zpět. Kolo trvá 30–45 s.\n\nDůraz: rozdělení úkolů, komunikace a týmová bojovnost.",
                6, 30, 8, 15, 2, 1, 15, 20, "Poziční hra|Souboje|Odebírání míčku", Game, "Výzva"),

            // 4. Týmová bojovnost
            new("Jeden za všechny",
                "Hra 3 na 3. Pokud jeden hráč ztratí míček, spoluhráč mu musí pomoci do tří sekund. Bod získává tým za společné získání míčku zpět; samostatné odebrání bez pomoci = půl bodu. Variantně bod i za správně provedenou společnou obrannou činnost.\n\nCíl: hráči se učí, že na souboje nejsou sami.",
                6, 30, 10, 20, 2, 1, 15, 20, "Presink|Poziční hra|Odebírání míčku", Game, "3 x 3|Hra"),
            new("Vlna presinku",
                "Čtyři útočníci proti třem obráncům. Obránci musí společně získat míček: první napadá, druhý zajišťuje, třetí uzavírá prostor. Po zisku se role mění.\n\nCíl: bojovnost je také správná spolupráce a taktika.",
                7, 30, 8, 15, 2, 2, 15, 20, "Presink|Poziční hra|Rozhodování|Osobní obrana", Game),
            new("Zachraň spoluhráče",
                "Hra 3 na 3. Trenér určí jednoho hráče, který má při ztrátě míčku okamžitě získat pomoc spoluhráče. Pokud mu druhý hráč pomůže a společně získají míček, získávají bonusový bod. Po každé akci se určený hráč mění.\n\nCíl: aktivní pomoc, komunikace a týmová odpovědnost.",
                6, 30, 8, 15, 2, 1, 15, 20, "Poziční hra|Presink", Game, "3 x 3|Hra"),
            new("Nikdo nesmí vypnout",
                "Hra 4 na 4. Trenér sleduje jednoho náhodně vybraného hráče (hráči nevědí koho). Pokud tento hráč přestane po ztrátě aktivně pracovat, jeho tým přichází o bod. Variantně: hra s přechodovými situacemi, za aktivní nápravu chyby dostává tým bonus.\n\nCíl: aktivita bez ohledu na to, zda je hráč právě u míčku.",
                8, 30, 10, 30, 2, 1, 15, 20, "Přechod útok/obrana|Presink|Rozhodování", Game, "4 x 4|Hra"),
            new("Gól začíná soubojem",
                "Hra 3 na 3 nebo 4 na 4. Gól se započítá pouze tehdy, pokud mu předchází získaný míček nebo vyhraný souboj. Trenér rozhoduje, zda šlo o skutečně aktivní získání. Střídání po 45–60 s.\n\nCíl: propojit bojovnost s herním výsledkem.",
                6, 30, 10, 30, 2, 1, 15, 20, "Souboje|Odebírání míčku|Zakončení pod tlakem", Game, "3 x 3|4 x 4|Hra"),

            // 5. Kondičně-soutěžní
            new("Štafeta se soubojem",
                "Hráči ve dvou až třech týmech. Každý vede míček kolem kuželů, na konci musí vyhrát krátký souboj 1 na 1 s připraveným soupeřem, teprve poté předá štafetu. Kdo souboj prohraje, akci opakuje.\n\nVarianta: po každém kole přidej jiný úkol – střelbu, přihrávku nebo obranný zákrok.",
                8, 30, 8, 15, 2, 0, 10, 20, "Kontrola míčku|Souboje|Rychlost", BallCones, "Štafeta"),
            new("Doběhni a získej",
                "Hráči startují ve dvou řadách. Trenér vyhodí míček 8–12 m před ně, hráči sprintují a snaží se ho získat. Vítěz musí zakončit do malé branky. 4–6 opakování na hráče.\n\nDůraz: první krok, maximální nasazení a dokončení akce.",
                4, 30, 6, 12, 2, 0, 10, 20, "Akcelerace|Souboje|Zakončení pod tlakem", Ball + "|Florbalová branka", "1 x 1"),
            new("Bojuj i na konci",
                "Hra 3 na 3 (nebo 4 na 4) po dobu 60 s, cílem je získat co nejvíce míčků. Odpočinek 60–90 s, celkem 3–5 sérií. V poslední sérii bonusový bod za získání míčku v posledních 10 s.\n\nHodnoť aktivitu a rozhodování, ne bezhlavé sprintování.",
                6, 30, 8, 30, 2, 1, 15, 20, "Vytrvalost|Odebírání míčku|Souboje", Game, "3 x 3|4 x 4|Hra"),
            new("Nekonečný souboj",
                "Dva týmy proti sobě. Trenér postupně vhazuje míčky do prostoru. Jakmile tým získá míček, musí ho dopravit do malé branky; trenér ihned vhazuje další. Kolo 45 s, odpočinek 60–90 s.\n\nDůraz: opakované zapojení do soubojů, ne jeden maximální sprint.",
                6, 30, 8, 15, 2, 1, 15, 20, "Souboje|Vytrvalost|Výbušnost", Game, "Výzva"),
            new("Poslední hráč",
                "Čtyři hráči v řadě. Trenér vyhodí míček do prostoru, první tři vyrážejí za míčkem. Čtvrtý musí nejprve oběhnout kužel a teprve pak se zapojit – jeho úkolem je zachránit situaci a získat míček. Role se střídají.\n\nDůraz: nevzdávat situaci ani při nevýhodném postavení.",
                4, 30, 6, 12, 2, 1, 15, 20, "Rychlost|Odebírání míčku|Osobní obrana", BallCones),

            // 6. Mentální
            new("Ještě jeden pokus",
                "Hráč dostane úkol 1 na 1. Pokud prohraje, okamžitě následuje druhý pokus, při další prohře třetí. Úspěch se hodnotí podle toho, jak hráč reaguje na předchozí neúspěch. Dvojice střídej (i výkonnostně odlišné soupeře).\n\nCíl: naučit se nevzdávat po první neúspěšné akci.",
                2, 30, 8, 20, 2, 1, 5, 10, "Souboje|Odebírání míčku", BallCones, "1 x 1"),
            new("Nikdy není konec",
                "Hra 3 na 3. Jeden tým začíná za stavu 0:3 a má dvě minuty na obrat. Po každé inkasované brance musí okamžitě pokračovat. Role se střídají.\n\nCíl: psychická odolnost, pozitivní reakce na neúspěch a víra v obrat.",
                6, 30, 8, 15, 2, 1, 15, 20, "Rozhodování|Poziční hra|Zakončení pod tlakem", Game, "3 x 3|Hra"),

            // 7. Speciální herní formy
            new("Hra o mantinel",
                "Hra 3 na 3 / 4 na 4. Gól platí pouze po získání míčku u mantinelu.\n\nRozvíjí: soubojovost.",
                6, 30, 8, 15, 2, 1, 15, 20, "Souboje|Odebírání míčku", Game + "|Mantinely", "Hra"),
            new("Hra o roh",
                "Hra 3 na 3 / 4 na 4. Gól platí pouze po získání míčku v rohu hřiště.\n\nRozvíjí: odvahu a důraz.",
                6, 30, 8, 15, 2, 1, 15, 20, "Souboje|Odebírání míčku", Game + "|Mantinely", "Hra"),
            new("Hra s handicapem",
                "Jeden tým hraje s jedním hráčem méně (oslabení), případně brání těsný výsledek. Po 2 min výměna rolí.\n\nRozvíjí: obětavost a spolupráci.",
                7, 30, 8, 15, 2, 1, 15, 20, "Osobní obrana|Poziční hra|Rozhodování", Game, "Hra"),
            new("Hra o druhý míček",
                "Hra 3 na 3 s brankáři. Po každé střele se bojuje o dorážku. Gól z první střely = 1 bod, gól po dorážce = 2 body. Obránci získávají bonus za vyřešení druhého míčku.\n\nRozvíjí: důslednost a reakci.",
                6, 30, 8, 30, 2, 1, 15, 20, "Tečování a dorážka|Souboje|Výbušnost", Game, "3 x 3|Hra", 0, 2),
            new("Hra na tři souboje",
                "Hra 3 na 3 / 4 na 4. Tým musí před gólem vyhrát tři osobní souboje.\n\nRozvíjí: vytrvalost.",
                6, 30, 8, 15, 2, 1, 15, 20, "Souboje|Odebírání míčku|Vytrvalost", Game, "Hra"),

            // Specializovaná zásobárna (41–58)
            new("Souboj bez výmluv",
                "Prostor 5 × 5 m. Dva hráči proti sobě, trenér vhodí míček. Oba se snaží získat míček a dopravit ho na svou koncovou čáru. Souboj max. 15 s, 5 opakování, střídání soupeřů.\n\nBod: za aktivní vstup do souboje a pokus získat míček – nejen za vítězství.",
                2, 30, 8, 15, 2, 0, 5, 5, "Souboje|Odebírání míčku|Výbušnost", BallCones, "1 x 1"),
            new("Udrž míček pod tlakem",
                "Jeden hráč s míčkem uvnitř čtverce 4 × 4 m, druhý se snaží míček získat. První musí vydržet 10 s. Po zisku se role okamžitě mění.\n\nBod: za získání nebo udržení míčku. Důraz na práci nohou a správné krytí.",
                2, 30, 5, 10, 2, 1, 4, 4, "Kontrola míčku|Obratnost|Odebírání míčku", BallCones, "1 x 1"),
            new("Roh patří nám",
                "Prostor 4 × 4 m u mantinelu. Dva hráči soupeří o míček, vítěz ho musí vyvézt ven a přihrát spoluhráči. 20 s na souboj.\n\nBod: za získání a bezpečné vyvedení míčku.",
                3, 30, 5, 10, 2, 1, 4, 4, "Souboje|Kontrola míčku|Uvolňování se pro přihrávku", Ball + "|Mantinely", "1 x 1"),
            new("Startovní nevýhoda",
                "Jeden hráč začíná o 2 m dál od míčku. Na signál trenéra se oba snaží získat míček; hráč z nevýhodné pozice se snaží soupeře dostihnout. Poté výměna rolí.\n\nBod: za získání míčku z nevýhodné pozice.",
                2, 30, 5, 10, 2, 0, 5, 12, "Akcelerace|Souboje|Výbušnost", BallCones, "1 x 1"),
            new("Reakce na chybu",
                "Hra 3 na 3. Trenér během hry nečekaně zakřičí „ZTRÁTA!“ – tým s míčkem ho okamžitě předá soupeři a původně útočící tým musí do tří sekund vyvinout aktivní tlak. Varianta: náhodné změny držení míčku.\n\nBod: za včasnou a správnou reakci všech hráčů.",
                6, 30, 8, 20, 2, 1, 12, 15, "Přechod útok/obrana|Presink|Výbušnost", Game, "3 x 3|Hra"),
            new("Druhá vlna",
                "Hra 2 na 2, další dva hráči čekají za mantinelem. Po ztrátě míčku nastupuje druhá dvojice a musí okamžitě pomoci v obranné činnosti. Po zisku hra pokračuje.\n\nBod: za týmové získání míčku do pěti sekund.",
                4, 30, 8, 15, 2, 1, 12, 15, "Presink|Poziční hra|Přechod útok/obrana", Game, "2 x 2"),
            new("Chyba není konec",
                "Hráč dostane míček a provede určenou akci (např. přihrávku). Trenér úmyslně vytvoří situaci, kdy je míček ztracen. Hráč musí okamžitě vyvinout tlak na soupeře, další hráči zajišťují prostor.\n\nBod: za správnou reakci po vlastní chybě.",
                3, 30, 5, 10, 2, 1, 10, 15, "Přechod útok/obrana|Presink|Výbušnost", BallCones),
            new("Míček ještě není ztracený",
                "Trenér vyhodí míček 8–10 m před hráče. Hráč musí sprintovat, získat míček a zakončit. Druhý hráč startuje se zpožděním 1–2 s a snaží se akci zastavit. 4–5 opakování na hráče.\n\nBod: za dokončení akce i za úspěšný obranný návrat.",
                2, 30, 6, 12, 2, 1, 10, 20, "Akcelerace|Rychlost|Zakončení pod tlakem|Osobní obrana", Ball + "|Florbalová branka", "1 x 1"),
            new("Druhý a třetí míček",
                "Brankář chytá střelu, trenér ihned vhazuje další míček před branku. Dva útočníci a dva obránci bojují o dorážku. Po třech vhozených míčcích střídání.\n\nBod: za aktivní práci na dorážce a bezpečné získání míčku.",
                5, 30, 8, 15, 2, 1, 10, 12, "Tečování a dorážka|Souboje|Výbušnost", Game, "2 x 2", 1, 1),
            new("Nikdo nesmí přestat",
                "Hra 3 na 3. Trenér vhazuje další míček vždy, když předchozí opustí vyznačený prostor (i do různých částí hřiště). Hráči musí okamžitě reagovat na novou situaci. Série 45 s, odpočinek 60 s.\n\nBod: za každou aktivní reakci týmu na nový míček.",
                6, 30, 8, 30, 2, 1, 15, 20, "Výbušnost|Přechod útok/obrana|Vytrvalost", Game, "3 x 3|Hra"),
            new("Když prohraješ, pomůžu ti",
                "Hra 3 na 3. Když hráč ztratí míček, jeho nejbližší spoluhráč musí okamžitě přistoupit a pomoci mu v presinku, třetí hráč zajišťuje prostor. Trenér sleduje správnost reakcí.\n\nBod: za společné získání míčku a správné zajištění.",
                6, 30, 8, 20, 2, 1, 12, 15, "Presink|Poziční hra|Osobní obrana", Game, "3 x 3"),
            new("Tři proti třem, ale nikdo sám",
                "Hra 3 na 3 v prostoru 15 × 12 m. Hráč nesmí napadat soupeře bez zajištění spoluhráče; druhý musí být připraven uzavřít prostor, třetí hlídá přihrávkovou možnost.\n\nBod: za správně provedený týmový obranný zákrok.",
                6, 30, 8, 20, 2, 2, 12, 15, "Presink|Osobní obrana|Rozhodování|Poziční hra", Game, "3 x 3"),
            new("Všichni se musí zapojit",
                "Hra 4 na 4 (později 5 na 5). Gól platí pouze tehdy, pokud se před ním dotknou míčku alespoň tři různí hráči týmu. Po ztrátě musí všichni přejít do obrany. Úseky 2–3 min; bonus za společné získání míčku.\n\nBod: za gól a týmovou spolupráci.",
                8, 30, 10, 30, 2, 1, 15, 20, "Poziční hra|Přechod útok/obrana|Uvolňování se pro přihrávku", Game, "4 x 4|Hra"),
            new("Týmová záchrana",
                "Hra 4 na 4. Jeden hráč dostane v obranné činnosti nevýhodnou pozici, ostatní tři musí společně vyřešit vzniklou situaci. Trenér sleduje komunikaci a vzájemné zajištění.\n\nBod: za společnou záchranu situace, ne za individuální zákrok.",
                8, 30, 8, 30, 2, 2, 15, 20, "Poziční hra|Osobní obrana|Presink", Game, "4 x 4|Hra"),
            new("Prohráváme 0:3",
                "Hra 4 na 4. Jeden tým začíná s handicapem 0:3, časový limit 4 min. Trenér nezasahuje do taktiky, jen sleduje reakce hráčů. Poté výměna rolí.\n\nBod: za aktivitu a týmovou spolupráci, nejen za obrat.",
                8, 30, 10, 30, 2, 1, 15, 20, "Rozhodování|Poziční hra|Zakončení pod tlakem", Game, "4 x 4|Hra"),
            new("Posledních 30 sekund",
                "Hra 4 na 4. Jeden tým prohrává 1:2 a má 30 s na vyrovnání, druhý musí výsledek ubránit. Trenér mění situace a role.\n\nBod: za správné rozhodování, komunikaci a nepolevující aktivitu.",
                8, 30, 8, 20, 2, 1, 15, 20, "Rozhodování|Zakončení pod tlakem|Osobní obrana", Game, "4 x 4|Hra"),
            new("Chyba a okamžitá náprava",
                "Hráč dostane míček a provede přihrávku. Pokud nevyjde, okamžitě následuje obranná situace 1 na 1 – hráč se musí vrátit do správného postavení a pokračovat. Po každé akci střídání.\n\nBod: za kvalitní reakci po vlastní chybě.",
                3, 30, 8, 20, 2, 1, 10, 15, "Přechod útok/obrana|Osobní obrana|Uvolňování se pro přihrávku", BallCones, "1 x 1"),
            new("Bojujeme do poslední vteřiny",
                "Hra 3 na 3 (nebo 5 na 5). Trenér každých 30 s mění skóre na tabuli – hráči jednou prohrávají, jednou vedou, jednou hrají nerozhodně a musí reagovat na vývoj utkání.\n\nBod: za zachování aktivního herního projevu bez ohledu na skóre.",
                6, 30, 10, 30, 2, 1, 15, 20, "Rozhodování|Poziční hra|Presink", Game, "3 x 3|5 x 5|Hra"),

            // Doplňkové aktivity pro strukturu tréninků
            new("Reakční honička s míčkem",
                "Všichni hráči vedou míček v prostoru, jeden až dva honiči. Na signál trenéra změna směru, start, otočka nebo přechod do obranného postoje. Postupně zvyšuj tempo.\n\nCíl: aktivace a soutěžní atmosféra.",
                8, 30, 10, 15, 1, 0, 20, 20, "Výbušnost|Kontrola míčku|Akcelerace", BallCones, "Rozcvička"),
            new("Reakční starty na signál",
                "Dvojice, trenér vhazuje míček a hráči startují na signál (zvukový / vizuální) z různých poloh. Měníš vzdálenost i směr; končí rychlým soubojem o volný míček.\n\nCíl: první krok a rychlost reakce.",
                2, 30, 10, 15, 1, 0, 20, 20, "Výbušnost|Akcelerace", BallCones, "Rozcvička"),
            new("Dynamická rozcvička s míčkem",
                "Dynamické rozcvičení, koordinační cvičení, pohybové hry ve dvojicích a práce s míčkem (vedení, kličky, přihrávky). Volitelně zakonči střelbou na bránu.",
                1, 30, 10, 15, 1, 0, 20, 20, "Koordinace|Kontrola míčku", BallCones, "Rozehřátí"),
            new("Přihrávky v pohybu s komunikací",
                "Skupiny 4–6 hráčů, přihrávky v pohybu, hráči neustále mění pozice a hlasitě komunikují (volání jména, „hraj“, „mám“).",
                4, 30, 10, 15, 1, 0, 15, 20, "Uvolňování se pro přihrávku|Poziční hra", BallCones, "Rozehřátí"),
            new("Zdvojení soupeře",
                "Situace 1 na 1 a 2 na 1 v prostoru 10 × 10 m. Obránce napadá hráče s míčkem, druhý obránce přistupuje a zdvojuje; po zisku společný protiútok na malou branku.\n\nDůraz: kdo napadá, kdo zajišťuje, komunikace.",
                3, 30, 7, 15, 2, 1, 10, 10, "Presink|Odebírání míčku|Poziční hra", Game, "2 x 1"),
            new("Hra 2 na 2 s vhazováním",
                "Prostor 15 × 12 m, dvě malé branky, hra 45 s. Po každém míčku trenér okamžitě vhazuje další. Bonusový bod za získání míčku po prohraném prvním souboji.",
                4, 30, 10, 30, 2, 1, 12, 15, "Souboje|Výbušnost|Odebírání míčku", Game, "2 x 2|Hra"),
            new("Hra 4 na 4 s bodováním bojovnosti",
                "Hra 4 na 4. Gól = 1 bod, další body za bojovnost:\n- aktivní vstup do souboje / získání míčku / reakce po ztrátě +1, doběhnutí míčku +2 (týdny 1–2)\n- pomoc spoluhráči, správné zdvojení +2, týmové získání míčku +3, společný protiútok +2 (týdny 3–4)\n- aktivní reakce při prohrávání, správná reakce po chybě +2, záchrana ztracené situace, týmová obranná práce +3 (týdny 5–6)\n\nBody za skutečně předvedené chování – ne za hlasitost, agresivitu nebo pouhé běhání.",
                8, 30, 10, 30, 2, 1, 15, 20, "Souboje|Presink|Přechod útok/obrana|Poziční hra", Game, "4 x 4|Hra"),
            new("Modelové závěry zápasů",
                "Situace po 1–2 min:\n- prohráváme 1:2, zbývá minuta,\n- vedeme 2:1, zbývá minuta,\n- nerozhodný stav, poslední útok,\n- hrajeme v oslabení.\nTrenér střídá týmy a role.",
                8, 30, 8, 30, 2, 2, 20, 40, "Rozhodování|Zakončení pod tlakem|Osobní obrana|Poziční hra", Game, "Hra", 0, 2),
            new("Modelový zápas s hodnocením bojovnosti",
                "Zápas 5 na 5 podle běžných pravidel, výkonnostně vyrovnaná družstva, bez umělých bonusů. Trenér nezasahuje do každé situace a zaznamenává pět ukazatelů bojovnosti: vstup do soubojů, reakce po ztrátě, dobíhání míčků, pomoc spoluhráčům, aktivita při nepříznivém výsledku.",
                10, 30, 20, 40, 2, 1, 20, 40, "Souboje|Přechod útok/obrana|Presink|Rozhodování", Game, "5 x 5|Hra", 0, 2),
            new("Reflexe a vyhodnocení bojovnosti",
                "Zklidnění, protažení a krátká týmová reflexe:\n- vyhlášení nejlepšího bojovníka a ocenění „neviditelné práce“ (návrat do obrany, pomoc spoluhráči, opakovaný pokus),\n- kapitán bojovnosti tréninku řekne, kdo mu nejvíc pomohl,\n- otázka dne (např. „V jaké situaci jsem dnes překonal nechuť jít do souboje?“),\n- body do týmové tabulky.\n\nTři věty: 1) Nemusíš vyhrát každý souboj, ale musíš do něj jít. 2) Když uděláš chybu, tvoje další akce začíná okamžitě. 3) Když bojuje spoluhráč, bojuje s ním celý tým.",
                1, 30, 5, 10, 0, 0, 10, 10, "", "", "Protahování"),
        ];

        // ---------------------------------------------------------------- tréninky
        private const string Warm = "Zahřátí a aktivace";
        private const string Indiv = "Individuální průprava";
        private const string Stations = "Stanoviště (3 × 7 min + přesun)";
        private const string StationsDesc = "Tři barevná družstva (7–9 hráčů), každé na jednom stanovišti 7 min, 1 min přesun. Při 1 na 1 hrají 2–3 dvojice současně, ostatní připravují další souboj nebo pozorují s úkolem (např. reakce do 3 s po ztrátě).";
        private const string Pause = "Aktivní pauza a instruktáž";
        private const string PauseDesc = "Pití, krátká instruktáž a vysvětlení pravidel herní části.";
        private const string Main = "Hlavní herní část";
        private const string Final = "Soutěžní závěr";
        private const string Reflex = "Zklidnění a reflexe";
        private const string ReflexAct = "Reflexe a vyhodnocení bojovnosti";

        private const string CommonBefore = "Tři barevná družstva (červení, modří, zelení) po 7–8 hráčích, výkonnostně vyrovnaná, stejná po celých 6 týdnů. Zvol kapitána bojovnosti tréninku. Pravidla: 1) Po ztrátě míčku okamžitě reaguji. 2) Každý míček je stále hratelný. 3) Když spoluhráč prohrává, pomáhám mu. 4) Po chybě pokračuji. 5) Bojuji až do poslední sekundy. Pomůcky: 30–40 míčků, 30 kuželů, 3 barvy dresů, 6 malých branek, 2 velké branky, stopky, tabule na body.";

        private static P[] Std(string warm, P[] indiv, string st1, string st2, string st3, string main, string mainDesc, string final, string finalDesc = "") =>
        [
            new(Warm, 15, warm),
            .. indiv,
            new(Stations, 25, $"{st1}|{st2}|{st3}", StationsDesc),
            new(Pause, 10, "", PauseDesc),
            new(Main, 30, main, mainDesc),
            new(Final, 12, final, finalDesc),
            new(Reflex, 8, ReflexAct),
        ];

        private static P[] One(string a, string desc = "") => [new(Indiv, 20, a, desc)];
        private static P[] Two(string a, string b) => [new(Indiv + " I", 10, a), new(Indiv + " II", 10, b)];

        private static readonly T[] Trainings =
        [
            // Týden 1 – ODBLOKUJEME STRACH ZE SOUBOJŮ
            new("Bojujeme za tým 01 – Jdu do každého souboje",
                "Týden 1 (osobní odvaha), trénink A. Hráči musí pochopit, že souboj je běžná součást florbalu, ne něco nepříjemného.",
                "Souboje|Odebírání míčku|Výbušnost",
                CommonBefore + " Pokyn: „Nezajímá mě, jestli vyhraješ každý souboj. Zajímá mě, jestli do něj skutečně jdeš.“",
                "Bodování 1.–2. týden: aktivní vstup do souboje +1, získání míčku +1, okamžitá reakce po ztrátě +1, doběhnutí míčku +2.",
                Std("Reakční honička s míčkem", Two("Souboj bez výmluv", "Udrž míček pod tlakem"),
                    "Míček patří tomu, kdo ho chce víc", "Vydrž co nejdéle", "Souboj u mantinelu",
                    "Králové hřiště", "Dvě malé plochy, 1 na 1 (30 s), následně 2 na 2. Vítěz zůstává, každý min. 3 souboje.",
                    "Poslední míček", "Soutěž tří družstev.")),
            new("Bojujeme za tým 02 – Nevzdám ani prohraný souboj",
                "Týden 1 (osobní odvaha), trénink B. Pokračovat v souboji i po prvním neúspěchu.",
                "Souboje|Akcelerace|Odebírání míčku",
                CommonBefore,
                "Bodování 1.–2. týden: aktivní vstup do souboje +1, získání míčku +1, okamžitá reakce po ztrátě +1, doběhnutí míčku +2.",
                Std("Reakční starty na signál", Two("Startovní nevýhoda", "Míček ještě není ztracený"),
                    "Poslední hráč", "Udrž míček pod tlakem", "Doběhni a získej",
                    "Hra 2 na 2 s vhazováním", "Bonusový bod za získání míčku po prohraném prvním souboji.",
                    "Štafeta se soubojem")),
            new("Bojujeme za tým 03 – Bojuji i proti silnějšímu",
                "Týden 1 (osobní odvaha), trénink C. Souboje s výkonnostně odlišnými soupeři a přenos do hry.",
                "Souboje|Odebírání míčku|Zakončení pod tlakem",
                CommonBefore,
                "Vyhodnocení týdne: pochval hráče, který se nejvíce zlepšil v ochotě vstupovat do soubojů – ne jen nejlepšího v soubojích.",
                Std("Dynamická rozcvička s míčkem", One("Ještě jeden pokus", "Souboje s výkonnostně odlišnými soupeři, střídání dvojic."),
                    "Souboj bez výmluv", "Vydrž co nejdéle", "Doběhni a získej",
                    "Gól začíná soubojem", "Hra 3 na 3, gól platí jen po aktivně vyhraném souboji. Střídání po 45–60 s.",
                    "Souboj o dva míčky", "Týmová soutěž o míčky.")),

            // Týden 2 – PO ZTRÁTĚ OKAMŽITĚ REAGUJEME
            new("Bojujeme za tým 04 – První tři sekundy",
                "Týden 2 (přepínání z útoku do obrany), trénink A. Po ztrátě míčku žádná prodleva.",
                "Presink|Přechod útok/obrana|Poziční hra",
                CommonBefore + " Úkol: ztráta míčku není důvod zastavit, ale signál k další práci.",
                "Bodování 1.–2. týden: aktivní vstup do souboje +1, získání míčku +1, okamžitá reakce po ztrátě +1, doběhnutí míčku +2.",
                Std("Reakční starty na signál", Two("Reakce na chybu", "Ztráta = okamžitý presink"),
                    "Chyba není konec", "Zdvojení soupeře", "Když prohraješ, pomůžu ti",
                    "Tři sekundy na záchranu", "Hra 3 na 3 na dvou plochách, 3 min hra / 1 min odpočinek, 3 série. Zisk do 3 s = 2 body, správný návrat a zajištění = 1 bod.",
                    "Nekonečný souboj", "Soutěž o nejrychlejší získání míčku.")),
            new("Bojujeme za tým 05 – Po vlastní chybě pokračuji",
                "Týden 2 (přepínání z útoku do obrany), trénink B. Okamžitá náprava vlastní chyby.",
                "Přechod útok/obrana|Presink|Osobní obrana",
                CommonBefore,
                "Sleduj hlavně hráče, který chybu udělal – reagoval okamžitě?",
                Std("Dynamická rozcvička s míčkem", One("Chyba a okamžitá náprava"),
                    "Chyba není konec", "Poslední hráč", "Zdvojení soupeře",
                    "Nikdo nesmí vypnout", "Hra 4 na 4 s přechodovými situacemi. Za aktivní nápravu chyby bonus pro tým.",
                    "Zachraň situaci")),
            new("Bojujeme za tým 06 – Automatická reakce",
                "Týden 2 (přepínání z útoku do obrany), trénink C. Reakce po ztrátě se stává automatickou.",
                "Presink|Přechod útok/obrana|Výbušnost",
                CommonBefore,
                "Vyhodnocení týdne: kdo po vlastní ztrátě zareagoval nejrychleji? Kdo pomohl spoluhráči?",
                Std("Reakční starty na signál", One("Reakce na chybu", "Náhodné změny držení míčku."),
                    "Ztráta = okamžitý presink", "Zachraň situaci", "Druhá vlna",
                    "Hra o každý míček", "Hra 4 na 4 bez přerušování – trenér vhazuje další míčky při přerušení nebo ztrátě.",
                    "Tři sekundy na záchranu", "Třísekundová týmová výzva.")),

            // Týden 3 – DOBÍHÁME KAŽDÝ MÍČEK
            new("Bojujeme za tým 07 – Žádný míček není ztracený",
                "Týden 3 (vytrvalost v herních situacích), trénink A. Odstranit rezignaci u zdánlivě ztracených míčků.",
                "Akcelerace|Souboje|Výbušnost",
                CommonBefore + " Úkol: každý míček je stále hratelný, dokud rozhodčí nepřeruší hru.",
                "Bodování 3.–4. týden: pomoc spoluhráči +2, správné zdvojení +2, týmové získání míčku +3, společný protiútok +2.",
                Std("Dynamická rozcvička s míčkem", Two("Míček ještě není ztracený", "Zachraň situaci"),
                    "Startovní nevýhoda", "Míček za každou cenu", "Doběhni a získej",
                    "Nikdo nesmí přestat", "Hra 3 na 3, míčky vhazované do různých částí hřiště.",
                    "Nekonečný souboj", "Závod o volné míčky.")),
            new("Bojujeme za tým 08 – Bojuji i při únavě",
                "Týden 3 (vytrvalost v herních situacích), trénink B. Kvalitní bojovnost i ve stavu únavy.",
                "Vytrvalost|Souboje|Odebírání míčku",
                CommonBefore + " Bezpečnost: krátké intenzivní úseky, dostatečný odpočinek, při zhoršení techniky sniž intenzitu.",
                "Bodování 3.–4. týden: pomoc spoluhráči +2, správné zdvojení +2, týmové získání míčku +3, společný protiútok +2.",
                Std("Reakční honička s míčkem", One("Reakční starty na signál", "Krátké rychlostní a reakční úkoly."),
                    "Míček za každou cenu", "Zachraň situaci", "Druhý a třetí míček",
                    "Bojuj i na konci", "Hra 4 na 4, série 60 s, odpočinek 60–90 s, 4–5 opakování. V posledních 10 s hodnoť aktivitu a rozhodování.",
                    "Poslední míček")),
            new("Bojujeme za tým 09 – Druhý míček rozhoduje",
                "Týden 3 (vytrvalost v herních situacích), trénink C. Dorážky a odražené míčky.",
                "Tečování a dorážka|Souboje|Výbušnost",
                CommonBefore,
                "Vyhodnocení týdne: kdo nejčastěji dobíhal zdánlivě ztracené míčky?",
                Std("Dynamická rozcvička s míčkem", One("Druhý a třetí míček", "Dorážky a odražené míčky."),
                    "Druhý a třetí míček", "Hra o druhý míček", "Míček za každou cenu",
                    "Hra o druhý míček", "Gól z první střely = 1 bod, po dorážce = 2 body. Obránci bonus za vyřešení druhého míčku.",
                    "Poslední míček", "Soutěž o druhý míček.")),

            // Týden 4 – JEDEN ZA VŠECHNY
            new("Bojujeme za tým 10 – Pomáháme si",
                "Týden 4 (týmová odpovědnost), trénink A. Souboj jednoho hráče je odpovědností celého týmu.",
                "Poziční hra|Presink|Odebírání míčku",
                CommonBefore + " Úkol: když prohraje souboj spoluhráč, automaticky mu pomáhám.",
                "Bodování 3.–4. týden: pomoc spoluhráči +2, správné zdvojení +2, týmové získání míčku +3, společný protiútok +2.",
                Std("Přihrávky v pohybu s komunikací", Two("Zdvojení soupeře", "Když prohraješ, pomůžu ti"),
                    "Zdvojení soupeře", "Když prohraješ, pomůžu ti", "Dva proti jednomu o míček",
                    "Jeden za všechny", "Hra 3 na 3 – bod i za správně provedenou společnou obrannou činnost.",
                    "Týmová záchrana")),
            new("Bojujeme za tým 11 – Bojujeme jako jeden celek",
                "Týden 4 (týmová odpovědnost), trénink B. Obranná spolupráce dvou a tří hráčů.",
                "Poziční hra|Presink|Osobní obrana",
                CommonBefore,
                "Každý hráč pojmenuje jednoho spoluhráče, který mu dnes pomohl.",
                Std("Reakční starty na signál", One("Tři proti třem, ale nikdo sám"),
                    "Zdvojení soupeře", "Vlna presinku", "Zachraň situaci",
                    "Všichni se musí zapojit", "Hra 4 na 4, následně 5 na 5. Gól jen po zapojení tří různých hráčů, bonus za společné získání míčku.",
                    "Souboj o dva míčky", "Soutěž týmů.")),
            new("Bojujeme za tým 12 – Nikdo nesmí zůstat sám",
                "Týden 4 (týmová odpovědnost), trénink C. Hráč po ztrátě nikdy nezůstane bez podpory.",
                "Poziční hra|Osobní obrana|Presink",
                CommonBefore,
                "Vyhodnocení týdne: kdo nejčastěji pomáhal spoluhráčům?",
                Std("Přihrávky v pohybu s komunikací", One("Když prohraješ, pomůžu ti", "Souboje s povinnou pomocí spoluhráče."),
                    "Dva proti jednomu o míček", "Zdvojení soupeře", "Z útoku do obrany",
                    "Týmová záchrana", "Hra 4 na 4 – hráč nesmí zůstat po ztrátě bez podpory, spoluhráči aktivně řeší situaci.",
                    "Jeden za všechny", "Týmová výzva.")),

            // Týden 5 – NEZLOMÍ NÁS NEPŘÍZNIVÝ VÝSLEDEK
            new("Bojujeme za tým 13 – Prohráváme, ale bojujeme",
                "Týden 5 (psychická odolnost), trénink A. Aktivita nezávislá na skóre.",
                "Rozhodování|Poziční hra|Zakončení pod tlakem",
                CommonBefore + " Hodnoť především aktivitu a týmovou komunikaci, ne výsledek.",
                "Bodování 5.–6. týden: aktivní reakce při prohrávání +2, správná reakce po chybě +2, záchrana zdánlivě ztracené situace +3, týmová obranná práce +3.",
                Std("Reakční starty na signál", Two("Reakce na chybu", "Chyba a okamžitá náprava"),
                    "Chyba není konec", "Startovní nevýhoda", "Doběhni a získej",
                    "Prohráváme 0:3", "Hra 4 na 4, jeden tým začíná 0:3, 4 min, poté výměna rolí.",
                    "Nikdy není konec", "Obrat zápasu.")),
            new("Bojujeme za tým 14 – Poslední minuta rozhoduje",
                "Týden 5 (psychická odolnost), trénink B. Herní situace pod časovým tlakem.",
                "Rozhodování|Zakončení pod tlakem|Osobní obrana",
                CommonBefore,
                "Otázka do reflexe: Co jsem udělal, když se nám nedařilo?",
                Std("Reakční honička s míčkem", One("Posledních 30 sekund", "Herní situace pod časovým tlakem."),
                    "Hra s handicapem", "Posledních 30 sekund", "Míček za každou cenu",
                    "Modelové závěry zápasů", "Prohráváme 1:2 / vedeme 2:1 / nerozhodně a poslední útok / oslabení – každá situace 1–2 min.",
                    "Posledních 30 sekund")),
            new("Bojujeme za tým 15 – Nezáleží na skóre",
                "Týden 5 (psychická odolnost), trénink C. Vedení i nepříznivý stav – stejná aktivita.",
                "Rozhodování|Presink|Souboje",
                CommonBefore,
                "Vyhodnocení týdne: kdo si udržel aktivitu i při prohrávání?",
                Std("Reakční honička s míčkem", Two("Souboj bez výmluv", "Reakce na chybu"),
                    "Souboj bez výmluv", "Ztráta = okamžitý presink", "Vlna presinku",
                    "Bojujeme do poslední vteřiny", "Hra 5 na 5, trenér v pravidelných intervalech mění skóre.",
                    "Souboj o dva míčky", "Týmová soutěž.")),

            // Týden 6 – BOJOVNOST JE NAŠE IDENTITA
            new("Bojujeme za tým 16 – Všechny dovednosti dohromady",
                "Týden 6 (přenos do zápasu), trénink A. Spojení všech návyků v kombinovaných situacích.",
                "Souboje|Presink|Přechod útok/obrana",
                CommonBefore,
                "Bodování 5.–6. týden: aktivní reakce při prohrávání +2, správná reakce po chybě +2, záchrana zdánlivě ztracené situace +3, týmová obranná práce +3.",
                Std("Dynamická rozcvička s míčkem", Two("Souboj bez výmluv", "Reakce na chybu"),
                    "Doběhni a získej", "Ztráta = okamžitý presink", "Zdvojení soupeře",
                    "Hra 4 na 4 s bodováním bojovnosti", "Gól = 1 bod, další body za souboje, presink a vzájemnou pomoc.",
                    "Hra o každý míček", "Soutěž o každý míček.")),
            new("Bojujeme za tým 17 – Generálka před zápasem",
                "Týden 6 (přenos do zápasu), trénink B. Modelový zápas a zápasové situace.",
                "Souboje|Přechod útok/obrana|Presink",
                CommonBefore,
                "Zaznamenej chování hráčů v modelovém zápase (hodnoticí arch 1–5 v pěti oblastech).",
                Std("Dynamická rozcvička s míčkem", Two("Míček za každou cenu", "Reakce na chybu"),
                    "Souboj bez výmluv", "Tři sekundy na záchranu", "Tři proti třem, ale nikdo sám",
                    "Modelový zápas s hodnocením bojovnosti", "Běžná pravidla, trenér nezasahuje, hodnotí přenesení návyků do hry.",
                    "Modelové závěry zápasů", "Zápasové situace.")),
            new("Bojujeme za tým 18 – Zkouška bojovnosti",
                "Týden 6, závěrečný trénink projektu. Hráči ukážou, co se za šest týdnů naučili.",
                "Souboje|Presink|Poziční hra",
                CommonBefore,
                "Slavnostní vyhodnocení: hráči zhodnotí vlastní pokrok, oceň různé typy přínosu pro tým, vyhlas vítěze šestitýdenní soutěže družstev. Kontrolní seznam: vstup do soubojů, reakce po ztrátě, dobíhání míčků, vzájemná pomoc, pokračování po chybě, aktivita při nepříznivém skóre, bojovnost v zápase, hráči sami oceňují bojovnost spoluhráčů. Po programu ponech 15–20 min bojovnosti v každém tréninku.",
                [
                    new(Warm, 15, "Reakční honička s míčkem", "Společná aktivace."),
                    new("Krátká soutěžní stanoviště", 20, "Králové hřiště"),
                    new("Kombinovaná průprava", 25, "Souboj bez výmluv|Reakce na chybu|Když prohraješ, pomůžu ti", StationsDesc),
                    new(Pause, 10, "", PauseDesc),
                    new("Závěrečný modelový zápas", 30, "Modelový zápas s hodnocením bojovnosti", "Dvě vyrovnaná družstva, 5 na 5, běžná pravidla, bez bonusů. Trenér sleduje pět ukazatelů bojovnosti."),
                    new(Final, 12, "Nekonečný souboj", "Týmová výzva."),
                    new("Slavnostní vyhodnocení", 8, ReflexAct),
                ]),
        ];

        private static string S(string s) => s.Replace("'", "''");

        private static string InList(string pipe) =>
            string.Join(",", pipe.Split('|', StringSplitOptions.RemoveEmptyEntries).Select(x => $"N'{S(x)}'"));

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            foreach (var a in Activities)
            {
                var sql = $@"
IF NOT EXISTS (SELECT 1 FROM [Activities] WHERE [CreatedByUserId] = N'{Marker}' AND [Name] = N'{S(a.Name)}')
BEGIN
    DECLARE @id int;
    INSERT INTO [Activities]
        ([Name],[Description],[PersonsMin],[PersonsMax],[GoaliesMin],[GoaliesMax],[DurationMin],[DurationMax],
         [Intensity],[Difficulty],[PlaceWidth],[PlaceLength],[Environment],[IsDraft],[CreatedAt],[CreatedByUserId])
    VALUES (N'{S(a.Name)}', N'{S(a.Desc)}', {a.PMin}, {a.PMax}, {a.GMin}, {a.GMax}, {a.DMin}, {a.DMax},
            {a.Intensity}, {a.Difficulty}, {a.W}, {a.L}, 1, 0, SYSUTCDATETIME(), N'{Marker}');
    SET @id = SCOPE_IDENTITY();
    INSERT INTO [ActivityAgeGroups] ([ActivityId],[AgeGroupId]) SELECT @id, [Id] FROM [AgeGroups] WHERE [Name] IN (N'U13', N'U15');";
                if (a.Skills != "")
                    sql += $@"
    INSERT INTO [ActivitySkill] ([ActivityId],[SkillId]) SELECT @id, MIN([Id]) FROM [Skills] WHERE [Name] IN ({InList(a.Skills)}) GROUP BY [Name];";
                if (a.Equip != "")
                    sql += $@"
    INSERT INTO [ActivityEquipments] ([ActivityId],[EquipmentId]) SELECT @id, MIN([Id]) FROM [Equipments] WHERE [Name] IN ({InList(a.Equip)}) GROUP BY [Name];";
                if (a.Tags != "")
                    sql += $@"
    INSERT INTO [ActivityTags] ([ActivityId],[TagId]) SELECT @id, MIN([Id]) FROM [Tags] WHERE [Name] IN ({InList(a.Tags)}) GROUP BY [Name];";
                migrationBuilder.Sql(sql + "\nEND");
            }

            foreach (var t in Trainings)
            {
                var goals = t.Goals.Split('|');
                string Goal(int i) => i < goals.Length
                    ? $"(SELECT MIN([Id]) FROM [Skills] WHERE [Name] = N'{S(goals[i])}')"
                    : "NULL";

                var sql = $@"
IF NOT EXISTS (SELECT 1 FROM [Trainings] WHERE [CreatedByUserId] = N'{Marker}' AND [Name] = N'{S(t.Name)}')
BEGIN
    DECLARE @t int, @p int;
    INSERT INTO [Trainings]
        ([Name],[Description],[Duration],[PersonsMin],[PersonsMax],[GoaliesMin],[GoaliesMax],[Intensity],[Difficulty],
         [CommentBefore],[CommentAfter],[Environment],[NoSpecificGoal],
         [TrainingGoalSkill1Id],[TrainingGoalSkill2Id],[TrainingGoalSkill3Id],[IsDraft],[IsIndividual],[CreatedAt],[CreatedByUserId])
    VALUES (N'{S(t.Name)}', N'{S(t.Desc)}', 120, 16, 30, 0, 2, 2, 1,
            N'{S(t.Before)}', N'{S(t.After)}', 1, 0,
            {Goal(0)}, {Goal(1)}, {Goal(2)}, 0, 0, SYSUTCDATETIME(), N'{Marker}');
    SET @t = SCOPE_IDENTITY();
    INSERT INTO [TrainingAgeGroups] ([TrainingId],[AgeGroupId]) SELECT @t, [Id] FROM [AgeGroups] WHERE [Name] = N'U15';";

                for (var i = 0; i < t.Parts.Length; i++)
                {
                    var p = t.Parts[i];
                    var acts = p.Activities.Split('|', StringSplitOptions.RemoveEmptyEntries);
                    sql += $@"
    INSERT INTO [TrainingParts] ([Name],[Description],[Order],[Duration],[TrainingId])
    VALUES (N'{S(p.Name)}', {(p.Desc == "" ? "NULL" : $"N'{S(p.Desc)}'")}, {i + 1}, {p.Duration}, @t);
    SET @p = SCOPE_IDENTITY();";
                    // Parallel groups share the 30-player roster (validator: sum of group PersonsMax <= training PersonsMax).
                    foreach (var act in acts)
                        sql += $@"
    INSERT INTO [TrainingGroups] ([PersonsMin],[PersonsMax],[ActivityId],[TrainingPartId])
    SELECT 1, {30 / acts.Length}, [Id], @p FROM [Activities] WHERE [CreatedByUserId] = N'{Marker}' AND [Name] = N'{S(act)}';";
                }

                migrationBuilder.Sql(sql + "\nEND");
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql($@"
DELETE tg FROM [TrainingGroups] tg JOIN [TrainingParts] tp ON tp.[Id] = tg.[TrainingPartId]
    JOIN [Trainings] t ON t.[Id] = tp.[TrainingId] WHERE t.[CreatedByUserId] = N'{Marker}';
DELETE tp FROM [TrainingParts] tp JOIN [Trainings] t ON t.[Id] = tp.[TrainingId] WHERE t.[CreatedByUserId] = N'{Marker}';
DELETE x FROM [TrainingAgeGroups] x JOIN [Trainings] t ON t.[Id] = x.[TrainingId] WHERE t.[CreatedByUserId] = N'{Marker}';
DELETE FROM [Trainings] WHERE [CreatedByUserId] = N'{Marker}'; -- fails (FK) if a training is already scheduled: intended
DELETE x FROM [ActivitySkill] x JOIN [Activities] a ON a.[Id] = x.[ActivityId] WHERE a.[CreatedByUserId] = N'{Marker}';
DELETE x FROM [ActivityEquipments] x JOIN [Activities] a ON a.[Id] = x.[ActivityId] WHERE a.[CreatedByUserId] = N'{Marker}';
DELETE x FROM [ActivityTags] x JOIN [Activities] a ON a.[Id] = x.[ActivityId] WHERE a.[CreatedByUserId] = N'{Marker}';
DELETE x FROM [ActivityAgeGroups] x JOIN [Activities] a ON a.[Id] = x.[ActivityId] WHERE a.[CreatedByUserId] = N'{Marker}';
DELETE FROM [Activities] WHERE [CreatedByUserId] = N'{Marker}'; -- fails (FK) if a user's training uses them: intended
");
        }
    }
}
