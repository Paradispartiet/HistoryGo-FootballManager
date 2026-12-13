// HG Football Manager — klubbkommunikasjon v3
//
// Dette er et rent presentasjonslag over eksisterende managerstate. Det lager
// konkrete mailer fra kamp, terminliste, trening, analyse, spiller-condition,
// stab og eksisterende innbokssignaler. Modulen skriver ingen state, flytter
// ingen Club Week-fase og beregner ingen ny effekt eller score.

export const CLUB_COMMUNICATION_VERSION = "historygo-football-manager.club-communication.v3";

const PHASE_DAY = Object.freeze({
  analysis: 1,
  inbox: 2,
  training: 3,
  match_prep: 5,
  matchday: 6,
  review: 7
});

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function text(value, fallback = "") {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

function number(value, fallback = 0) {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : fallback;
}

function currentDayIndex(context) {
  return PHASE_DAY[context?.clubWeekState?.phase] || 1;
}

function staffMember(context, acceptedTypes, fallbackName, fallbackRole) {
  const types = new Set(acceptedTypes);
  const member = asArray(context?.staff).find((entry) => types.has(entry?.staffType));
  return {
    name: text(member?.name, fallbackName),
    role: text(member?.roleLabel, fallbackRole)
  };
}

function stableMessage({
  id,
  threadId = id,
  dayIndex,
  time,
  sender,
  subject,
  preview,
  body = [],
  facts = [],
  guidance = null,
  action = null,
  links = [],
  choices = [],
  reply = null,
  priority = "normal",
  category = null,
  trigger = null,
  source = null,
  readIds = new Set()
}) {
  const normalizedAction = action?.label
    ? {
        label: text(action.label),
        target: text(action.target),
        focusId: text(action.focusId),
        kind: text(action.kind, "navigate")
      }
    : null;
  const normalizedLinks = [...asArray(links), ...(normalizedAction ? [normalizedAction] : [])]
    .map((link) => ({
      label: text(link?.label, "Åpne arbeidsflaten"),
      target: text(link?.target),
      focusId: text(link?.focusId),
      kind: text(link?.kind, "navigate")
    }))
    .filter((link, index, all) => link.target && all.findIndex((candidate) => (
      candidate.target === link.target && candidate.focusId === link.focusId
    )) === index);

  return {
    id: text(id),
    threadId: text(threadId, text(id)),
    dayIndex: Math.max(1, Math.min(7, Math.round(number(dayIndex, 1)))),
    time: text(time, "08:30"),
    sender: {
      name: text(sender?.name, "Klubbkontoret"),
      role: text(sender?.role, "Klubbkommunikasjon")
    },
    subject: text(subject, "Melding fra klubben"),
    preview: text(preview),
    body: asArray(body).map((line) => text(line)).filter(Boolean),
    facts: asArray(facts)
      .map((fact) => ({ label: text(fact?.label), value: text(fact?.value) }))
      .filter((fact) => fact.label && fact.value),
    guidance: guidance && typeof guidance === "object"
      ? {
          situation: text(guidance.situation),
          meaning: text(guidance.meaning),
          question: text(guidance.question),
          watch: text(guidance.watch)
        }
      : null,
    action: normalizedAction,
    links: normalizedLinks,
    choices: asArray(choices).map((choice) => ({
      id: text(choice?.id),
      label: text(choice?.label, "Svar"),
      description: text(choice?.description),
      selected: Boolean(choice?.selected),
      source: choice?.source || null
    })).filter((choice) => choice.id),
    reply: reply?.body || reply?.title
      ? { title: text(reply.title, "Svar registrert"), body: text(reply.body) }
      : null,
    category: (reply || asArray(choices).some((choice) => choice?.selected)) ? "information" : category || (asArray(choices).length ? "decision" : "advice"),
    trigger,
    priority: ["urgent", "high", "normal", "low"].includes(priority) ? priority : "normal",
    source,
    isRead: readIds.has(text(id))
  };
}

function scoreLine(lastMatch) {
  const own = Number(lastMatch?.score?.for ?? lastMatch?.goalsFor);
  const against = Number(lastMatch?.score?.against ?? lastMatch?.goalsAgainst);
  return Number.isFinite(own) && Number.isFinite(against)
    ? `${Math.max(0, Math.round(own))}–${Math.max(0, Math.round(against))}`
    : "";
}

function resultWord(lastMatch) {
  if (lastMatch?.outcome === "win") return "seieren";
  if (lastMatch?.outcome === "loss") return "tapet";
  if (lastMatch?.outcome === "draw") return "den uavgjorte kampen";
  return "forrige kamp";
}

function matchReviewMessage(context, readIds) {
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  const lastMatch = context?.lastMatch;
  const opponentName = text(lastMatch?.opponent?.name || lastMatch?.opponentName);
  const nextOpponent = text(context?.opponent?.name, "neste motstander");
  const analyst = staffMember(context, ["analyst", "opposition_analyst", "assistant_coach"], "Analyseavdelingen", "Analyse");
  const result = scoreLine(lastMatch);

  if (lastMatch && result && Number(lastMatch.playedInClubWeek) !== week) {
    return stableMessage({
      id: `club-mail:w${week}:match-review`,
      dayIndex: 1,
      time: "08:20",
      sender: analyst,
      subject: `Kampanalyse: ${opponentName || "forrige kamp"} (${result})`,
      category: "advice",
      trigger: { kind: "previous_match", matchId: lastMatch.id || null },
      preview: `${resultWord(lastMatch)} er registrert. Nå må hendelsene bli til ett konkret arbeidsproblem.`,
      body: [
        `${result ? `Resultatet ble ${result}` : "Kampen er ferdig"}${opponentName ? ` mot ${opponentName}` : ""}. Rapporten skiller mellom det som faktisk skjedde og det vi bare antar.`,
        `Før vi velger nytt arbeid må vi finne situasjonen som gjentok seg, managergrepet som påvirket den og konsekvensen som faktisk ble registrert.`,
        `Det funnet skal enten bli et treningsspørsmål eller legges bort. Det skal ikke bli en vag forklaring vi tar med oss fordi resultatet føltes godt eller dårlig.`
      ],
      facts: [
        { label: "Resultat", value: result || "Registrert" },
        { label: "Neste motstander", value: nextOpponent }
      ],
      guidance: {
        situation: `${result ? `${result} mot ${opponentName || "forrige motstander"}` : "Forrige kamp"} er det registrerte utgangspunktet.`,
        meaning: `Resultatet alene sier ikke hva laget bør endre før ${nextOpponent}. Kampforklaringen må vise en faktisk årsakskjede.`,
        question: "Hvilken gjentatt situasjon kunne vi påvirket med et annet valg eller bedre forberedelse?",
        watch: `Finn én atferd som kan trenes og senere observeres mot ${nextOpponent}.`
      },
      links: [
        { label: "Les kampanalysen", target: "analyse", focusId: "analyseMatchReport" },
        { label: "Ta funnet inn i trening", target: "trening", focusId: "trainingDayAssistant" }
      ],
      priority: "high",
      readIds
    });
  }

  if (!context?.opponent?.name || lastMatch) return null;
  return stableMessage({
    id: `club-mail:w${week}:week-analysis`,
    category: "advice",
    trigger: { kind: "scheduled_fixture", opponentId: context.opponent.id || null },
    dayIndex: 1,
    time: "08:20",
    sender: analyst,
    subject: `Første arbeidsbilde før ${nextOpponent}`,
    preview: "Vi trenger ett dokumentert problem før treningsuka får retning.",
    body: [
      `Start med laget vi faktisk har valgt og motstanderen vi faktisk skal møte: ${nextOpponent}.`,
      "Se deretter på oppstillingen og den terminfestede kampen. Et arbeidsproblem må beskrive en fotballsituasjon, ikke bare at laget bør bli bedre.",
      "Resten av uka skal kunne spores tilbake til dette problemet: trening, kampplan og det vi ser etter under kampen."
    ],
    facts: [{ label: "Neste motstander", value: nextOpponent }],
    guidance: {
      situation: `Uka starter før kampen mot ${nextOpponent}, uten en registrert etterkamp som kan gi retning.`,
      meaning: "Manageren må derfor formulere problemet fra faktisk lag og terminliste, ikke fra en generell fotballtekst.",
      question: `Hvilken situasjon i vårt eget lag er viktigst å undersøke før ${nextOpponent}?`,
      watch: "Velg noe som senere kan gjenkjennes i en konkret kampsekvens."
    },
    links: [
      { label: "Se sesong og neste kamp", target: "statistikk", focusId: "statsSummary" },
      { label: "Vurder oppstillingen", target: "tactics", focusId: "teamTacticsSelectedState" }
    ],
    priority: "high",
    readIds
  });
}

function conditionMessage(context, readIds) {
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  const physio = staffMember(context, ["physio", "physiotherapist", "doctor"], "Medisinsk apparat", "Fysio");
  const conditions = [...asArray(context?.playerConditions)].sort((a, b) => {
    const injuryDelta = Number(Boolean(b?.injury?.weeksOut)) - Number(Boolean(a?.injury?.weeksOut));
    return injuryDelta || number(b?.load) - number(a?.load);
  });
  const player = conditions[0] || null;
  const training = text(context?.training?.label, "dagens treningsøkt");

  if (player?.injury?.weeksOut) {
    const weeks = Math.max(1, Math.round(number(player.injury.weeksOut, 1)));
    return stableMessage({
      id: `club-mail:w${week}:medical`,
      dayIndex: 3,
      time: "08:05",
      sender: physio,
      subject: `${text(player.name, "En spiller")} er ikke klar for full trening`,
      category: "advice",
      trigger: { kind: "injury", playerId: player.playerId || null },
      preview: `Skaden krever kriterier for retur, ikke bare en dato i kalenderen.`,
      body: [
        `${text(player.name, "Spilleren")} er registrert ute i ${weeks} ${weeks === 1 ? "uke" : "uker"}.`,
        `Dagens plan er ${training}. Før vi øker belastningen må bevegelse, smerterespons og fotballspesifikke handlinger vurderes i riktig rekkefølge.`,
        "En returavgjørelse skal knyttes til hva spilleren må kunne gjøre i rollen, ikke bare til at fraværsperioden nærmer seg slutten."
      ],
      facts: [
        { label: "Spiller", value: text(player.name, player.playerId) },
        { label: "Registrert fravær", value: `${weeks} ${weeks === 1 ? "uke" : "uker"}` },
        { label: "Dagens plan", value: training }
      ],
      guidance: {
        situation: `${text(player.name, "Spilleren")} har et registrert skadefravær på ${weeks} ${weeks === 1 ? "uke" : "uker"}.`,
        meaning: `${training} kan ikke brukes som en vanlig full økt før returkriteriene er oppfylt.`,
        question: "Hvilke fotballhandlinger må spilleren tåle før full trening er forsvarlig?",
        watch: "Se etter reaksjon under belastning og etter økta, ikke bare om spilleren fullfører."
      },
      links: [
        { label: "Åpne individuell oppfølging", target: "trening", focusId: "trainingDayChangeIndividual" },
        { label: "Se hele belastningsbildet", target: "trening", focusId: "trainingDayCondition" }
      ],
      priority: "urgent",
      readIds
    });
  }

  if (player && number(player.load) >= 45) {
    const streak = Math.max(0, Math.round(number(player.consecutiveFullMatches)));
    return stableMessage({
      id: `club-mail:w${week}:medical`,
      dayIndex: 3,
      time: "08:05",
      sender: physio,
      subject: `${text(player.name, "En spiller")} bør vurderes før økta`,
      category: "advice",
      trigger: { kind: "player_load", playerId: player.playerId || null },
      preview: "Belastningen kommer fra bruken i kamp og må sees opp mot dagens treningskrav.",
      body: [
        `${text(player.name, "Spilleren")} har den tydeligste belastningen i gruppa${streak ? ` etter ${streak} fulle kamper på rad` : " etter de siste kampene"}.`,
        `Det betyr ikke automatisk hvile. Det betyr at ${training.toLowerCase()} må vurderes opp mot rollen og minuttene vi planlegger på lørdag.`,
        "Velger du full belastning, må du samtidig vite hvilken kampkapasitet du risikerer å svekke. Velger du avlastning, må du vite hvilket treningsmål spilleren mister."
      ],
      facts: [
        { label: "Spiller", value: text(player.name, player.playerId) },
        { label: "Belastningsgrunnlag", value: streak ? `${streak} fulle kamper på rad` : "Registrert kampbelastning" },
        { label: "Dagens plan", value: training }
      ],
      guidance: {
        situation: `${text(player.name, "Spilleren")} har lagets tydeligste registrerte belastningssignal${streak ? ` etter ${streak} fulle kamper` : ""}.`,
        meaning: "Valget står mellom treningsutbytte nå og beredskap til neste kamp; signalet avgjør ikke valget alene.",
        question: "Er dagens økt viktigere for denne spillerens rolle enn kapasiteten vi trenger på kampdag?",
        watch: "Følg intensitet, gjentatte aksjoner og om kvaliteten faller sent i økta."
      },
      links: [
        { label: "Vurder individuell belastning", target: "trening", focusId: "trainingDayChangeIndividual" },
        { label: "Se troppens tilstand", target: "trening", focusId: "trainingDayCondition" }
      ],
      priority: "high",
      readIds
    });
  }

  return null; // Fravær av signal er ikke en hendelse.
}

function trainingMessage(context, readIds) {
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  const assistant = staffMember(context, ["assistant_coach", "first_team_coach", "coach"], "Assistenttrener", "Trenerteam");
  const program = text(context?.training?.programLabel);
  const focus = text(context?.training?.focusLabel);
  const opponent = text(context?.opponent?.name, "motstanderen");
  const watch = text(context?.analysisPlan?.watch);

  if (!program && !focus) {
    if (!context?.opponent?.name) return null;
    return stableMessage({
      category: "advice",
      trigger: { kind: "missing_training_plan", opponentId: context.opponent.id || null },
      id: `club-mail:w${week}:training-follow-up`,
      dayIndex: 3,
      time: "14:30",
      sender: assistant,
      subject: "Vi mangler en rød tråd etter trenermøtet",
      preview: `Det er fortsatt ikke valgt program eller fokus før kampen mot ${opponent}.`,
      body: [
        "Vi kan ikke evaluere en økt som ikke har en tydelig hensikt.",
        `Velg ett program som setter belastningsrammen og ett fokus som beskriver fotballproblemet mot ${opponent}.`,
        "Først når de to valgene henger sammen, kan trenerteamet forklare hva øvelsene skal endre og hva vi skal se etter i kamp."
      ],
      facts: [
        { label: "Motstander", value: opponent },
        { label: "Treningsvalg", value: "Mangler" }
      ],
      guidance: {
        situation: `Program og fokus mangler før kampen mot ${opponent}.`,
        meaning: "Uten en belastningsramme og et fotballproblem kan økta gjennomføres, men ikke vurderes faglig.",
        question: `Hvilken situasjon må laget håndtere annerledes mot ${opponent}?`,
        watch: "Formuler én observerbar handling før du velger øvelser."
      },
      links: [
        { label: "Velg treningsprogram", target: "trening", focusId: "trainingDayChangeProgram" },
        { label: "Velg ukas fokus", target: "trening", focusId: "trainingDayChangeFocus" }
      ],
      priority: "urgent",
      readIds
    });
  }

  const label = [program, focus].filter(Boolean).join(" · ");
  return stableMessage({
    id: `club-mail:w${week}:training-follow-up`,
    dayIndex: 3,
    time: "14:30",
    sender: assistant,
    subject: `Trenerteamets råd: ${label}`,
    category: "advice",
    trigger: { kind: "selected_training_plan", program, focus },
    preview: watch || `Treningsvalget ${label} må bli til observerbar kampatferd.`,
    body: [
      `Ukas valgte arbeid er ${label}. Det er først nyttig når spillerne kjenner igjen situasjonen uten at vi stopper spillet.`,
      watch
        ? `I kampforberedelsen skal vi derfor holde fast ved dette observasjonspunktet: ${watch}`
        : `I kampforberedelsen må vi formulere én konkret atferd vi skal se etter mot ${opponent}.`,
      "Ikke vurder økta etter energi eller innsats alene. Vurder om spillerne fant løsningen oftere, tidligere og med bedre avstander."
    ],
    facts: [
      { label: "Program", value: program || "Ikke valgt" },
      { label: "Fokus", value: focus || "Ikke valgt" },
      { label: "Se etter", value: watch || "Må avklares i kampforberedelsen" }
    ],
    guidance: {
      situation: `${label} er valgt som ukas arbeid.`,
      meaning: `Treningsvalget har verdi først når atferden kan gjenkjennes mot ${opponent}.`,
      question: "Hvilken konkret handling skal bli lettere for spillerne i økta?",
      watch: watch || `Se om laget gjenkjenner den trente situasjonen uten instruksjon mot ${opponent}.`
    },
    links: [
      { label: "Åpne treningsøkta", target: "trening", focusId: "trainingDaySessions" },
      { label: "Se ukas fokus", target: "trening", focusId: "trainingDayFocus" }
    ],
    priority: "high",
    readIds
  });
}

function opponentMessage(context, readIds) {
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  const analyst = staffMember(context, ["opposition_analyst", "analyst", "assistant_coach"], "Analyseavdelingen", "Motstanderanalyse");
  const opponent = text(context?.opponent?.name, "neste motstander");
  const plan = context?.analysisPlan;
  if (!context?.opponent?.name) return null;

  if (plan?.hypothesis && plan?.countermeasureLabel) {
    return stableMessage({
      id: `club-mail:w${week}:opponent-plan`,
      dayIndex: 5,
      time: "08:35",
      sender: analyst,
      subject: `Kampbrief: planen mot ${opponent}`,
      category: "information",
      trigger: { kind: "saved_opponent_plan", opponentId: context.opponent.id || null },
      preview: text(plan.watch, "Hypotesen og motgrepet er klare. Nå må vi vite hva vi ser etter."),
      body: [
        `Hypotesen vår er: ${text(plan.hypothesis)}`,
        `Valgt motgrep er ${text(plan.countermeasureLabel)}. Risikoen vi aksepterer er ${text(plan.risk, "ikke tydelig formulert")}.`,
        `Under kampen skal vi se etter: ${text(plan.watch, "om motgrepet faktisk endrer kampbildet")}`,
        "Hvis observasjonen uteblir, vet vi ikke om hypotesen var feil, om motgrepet ikke ble utført, eller om motstanderen svarte på en ny måte. Det skillet skal kampanalysen gjøre etterpå."
      ],
      facts: [
        { label: "Motstander", value: opponent },
        { label: "Motgrep", value: text(plan.countermeasureLabel) },
        { label: "Risiko", value: text(plan.risk, "Ikke formulert") }
      ],
      guidance: {
        situation: `Vi møter ${opponent} med hypotesen «${text(plan.hypothesis)}».`,
        meaning: `${text(plan.countermeasureLabel)} skal påvirke dette problemet, men kan samtidig utløse risikoen: ${text(plan.risk, "ikke formulert")}.`,
        question: "Hvilke spillere og avstander må være riktige for at motgrepet skal fungere?",
        watch: text(plan.watch, "Se om motgrepet faktisk endrer den forventede situasjonen.")
      },
      links: [
        { label: "Åpne kampforberedelsen", target: "tactics", focusId: "teamTacticsSelectedState" },
        { label: "Se lagets system", target: "system", focusId: "managerSystemWorkspaceV2" }
      ],
      priority: "high",
      readIds
    });
  }

  return stableMessage({
    id: `club-mail:w${week}:opponent-plan`,
    dayIndex: 5,
    time: "08:35",
    sender: analyst,
    subject: `Motstanderplanen mot ${opponent} er ikke ferdig`,
    category: "advice",
    trigger: { kind: "missing_opponent_plan", opponentId: context.opponent.id || null },
    preview: "Vi har en terminfestet kamp, men mangler en lagret hypotese og et motgrep.",
    body: [
      `Vi vet hvem vi møter: ${opponent}. Det vi fortsatt mangler er én presis hypotese om problemet de skaper.`,
      "Beskriv først situasjonen: hvor ballen er, hvem som har fordelen og hvilket rom som er truet.",
      "Velg deretter ett motgrep, én risiko og én atferd vi skal følge under kampen. Uten dette blir kampplanen bare en oppstilling."
    ],
    facts: [
      { label: "Motstander", value: opponent },
      { label: "Analyseplan", value: "Mangler" }
    ],
    guidance: {
      situation: `${opponent} er terminfestet, men det finnes ingen lagret hypotese eller mottiltak.`,
      meaning: "Oppstillingen kan settes, men vi kan ikke forklare hvilket kampbilde den er ment å påvirke.",
      question: `Hvilken gjentakende situasjon forventer vi at ${opponent} forsøker å skape?`,
      watch: "Formuler én synlig atferd som kan bekrefte eller avkrefte hypotesen."
    },
    links: [
      { label: "Bygg kampforberedelsen", target: "club_analysis", focusId: "managerClubRoomDrawer" },
      { label: "Les lagets system", target: "system", focusId: "managerSystemWorkspaceV2" }
    ],
    priority: "urgent",
    readIds
  });
}

function pressMessage(context, readIds) {
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  const opponent = text(context?.opponent?.name, "motstanderen");
  const pressure = number(context?.clubWeekState?.mediaPressure, 0);
  if (pressure < 65 || !context?.opponent?.name) return null;
  const subject = pressure >= 65
    ? `Spørsmålene tiltar før ${opponent}`
    : `Dette kommer pressen til å spørre om før ${opponent}`;
  const preview = pressure >= 65
    ? "Mediebildet er krevende. Ett presist budskap er bedre enn flere forklaringer."
    : "Pressebildet er håndterbart, men laget og klubben må bruke samme språk.";

  return stableMessage({
    id: `club-mail:w${week}:press-brief`,
    dayIndex: 5,
    time: "12:45",
    sender: { name: "Presseansvarlig", role: "Kommunikasjon" },
    subject,
    preview,
    category: "advice",
    trigger: { kind: "media_pressure" },
    body: [
      `Hovedspørsmålet blir hvordan vi skal møte ${opponent} og hva treningsuka faktisk har forsøkt å endre.`,
      pressure >= 65
        ? "Ikke lov et resultat. Forklar problemet, arbeidet og hva publikum skal kunne kjenne igjen i laget."
        : "Vi trenger ikke skape en sak. Hold deg til planen, arbeidet og den observerbare atferden.",
      "Et godt svar binder sammen kampplanen og det laget faktisk har øvd på. Det skal være mulig å kontrollere svaret mot kampen etterpå."
    ],
    facts: [
      { label: "Kamp", value: opponent },
      { label: "Kommunikasjonsbehov", value: pressure >= 65 ? "Krevende mediebilde" : "Samlet budskap" }
    ],
    guidance: {
      situation: `${pressure >= 65 ? "Mediebildet er krevende" : "Pressebildet er håndterbart"} før ${opponent}.`,
      meaning: "Klubbens budskap bør forklare arbeidet uten å love et resultat eller røpe mer enn kampplanen tåler.",
      question: "Hva skal publikum kunne kjenne igjen i laget, uavhengig av resultatet?",
      watch: "Bruk samme observerbare atferd i pressebrief, kampforberedelse og etterkamp."
    },
    links: [
      { label: "Se kampforberedelsen", target: "tactics", focusId: "teamTacticsSelectedState" },
      { label: "Åpne Klubben", target: "board", focusId: "managerClubOrganization" }
    ],
    priority: pressure >= 65 ? "high" : "normal",
    readIds
  });
}

function postMatchMessage(context, readIds) {
  const lastMatch = context?.lastMatch;
  if (!lastMatch) return null;
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  if (Number(lastMatch.playedInClubWeek) !== week || !scoreLine(lastMatch)) return null;
  const assistant = staffMember(context, ["assistant_coach", "analyst", "first_team_coach"], "Assistenttrener", "Trenerteam");
  const opponent = text(lastMatch?.opponent?.name || lastMatch?.opponentName, "motstanderen");
  const result = scoreLine(lastMatch);
  return stableMessage({
    id: `club-mail:w${week}:post-match`,
    dayIndex: 7,
    time: "09:45",
    sender: assistant,
    subject: `Kamprapport: ${opponent}${result ? ` (${result})` : ""}`,
    category: "information",
    trigger: { kind: "completed_match", matchId: lastMatch.id || null },
    preview: `${result ? `${result} er resultatet.` : "Kampen er ferdig."} Nå må vi skille mellom intensjonen og det laget faktisk gjorde.`,
    body: [
      `${result ? `Kampen endte ${result}` : "Kampen er registrert"} mot ${opponent}.`,
      lastMatch.outcome === "win"
        ? "Vi fikk med oss en seier. Jeg anbefaler at vi beholder det som fungerte, men bruker kampanalysen til å finne eventuelle svakheter som resultatet skjuler."
        : lastMatch.outcome === "loss"
          ? "Vi fikk ikke resultatet vi ønsket. Jeg anbefaler at vi gjennomgår sjansene begge lag skapte og vurderer om problemet lå i kampplanen eller gjennomføringen."
          : "Resultatet gir oss et utgangspunkt for neste uke. Jeg anbefaler at vi ser på sjansene og vurderer hvor vi kunne skapt et bedre kampbilde.",
      "Kampanalysen ligger klar dersom du vil gå gjennom detaljene. Det er ikke nødvendig å svare på denne meldingen."
    ],
    facts: [
      { label: "Motstander", value: opponent },
      { label: "Resultat", value: result || "Registrert" }
    ],
    guidance: {
      situation: `${result ? `${result} mot ${opponent}` : `Kampen mot ${opponent}`} avslutter den registrerte manageruka.`,
      meaning: "Resultatet må kobles tilbake til treningsspørsmålet og kampplanen før vi bestemmer neste ukes arbeid.",
      question: "Oppstod situasjonen vi forberedte oss på, og endret motgrepet konsekvensen?",
      watch: "Ta med én dokumentert atferd videre; ikke bygg neste uke på resultatfølelsen alene."
    },
    links: [
      { label: "Åpne etterkampanalysen", target: "analyse", focusId: "analyseMatchReport" },
      { label: "Forbered neste treningsuke", target: "trening", focusId: "trainingDayAssistant" }
    ],
    priority: "high",
    readIds
  });
}

function existingSignalMessage(signal, context, readIds, index) {
  const week = Math.max(1, Math.round(number(context?.week, 1)));
  const dayIndex = Math.max(1, Math.min(currentDayIndex(context), Math.round(number(signal?.dayIndex, 2))));
  const selectedChoice = asArray(signal?.choices).find((choice) => choice?.selected);
  const body = asArray(signal?.body).length ? signal.body : [signal?.preview];
  const message = stableMessage({
    id: text(signal?.id, `club-mail:w${week}:signal:${index + 1}`),
    threadId: text(signal?.threadId, text(signal?.id)),
    dayIndex,
    time: text(signal?.time, ["08:30", "09:10", "09:45"][index] || "10:15"),
    sender: {
      name: text(signal?.senderName, "Klubbkontoret"),
      role: text(signal?.senderRole, "Klubbsignal")
    },
    subject: text(signal?.subject, "Melding fra klubben"),
    preview: text(signal?.preview),
    body,
    facts: signal?.facts,
    guidance: signal?.guidance || {
      situation: text(signal?.preview, "Klubben har sendt et nytt signal i den aktive manageruka."),
      meaning: text(body[0], "Signalet må vurderes opp mot det eksisterende klubb- og lagarbeidet."),
      question: asArray(signal?.choices).length
        ? "Hvilket svar støtter best det du faktisk vil gjøre videre?"
        : "Krever dette en beslutning nå, eller skal det bare tas med som kontekst?",
      watch: "Følg bare konsekvensene som den eksisterende innboksmotoren registrerer."
    },
    action: signal?.action,
    links: signal?.links,
    choices: signal?.choices,
    reply: selectedChoice?.reply || signal?.reply,
    priority: signal?.priority,
    category: signal?.category || (asArray(signal?.choices).length ? "decision" : signal?.action ? "advice" : "information"),
    trigger: signal?.trigger || { kind: "existing_inbox_signal", id: signal?.id || null },
    source: signal?.source || null,
    readIds
  });
  return { ...message, isRead: typeof signal?.isRead === "boolean" ? signal.isRead : message.isRead, archived: Boolean(signal?.archived), deliveredWeek: signal?.deliveredWeek || null };
}

export function normalizeClubMailSignal(signal, context = {}) {
  const readIds=new Set(asArray(context.readMessageIds));
  const message=existingSignalMessage(signal,{...context,clubWeekState:{phase:"review"}},readIds,0);
  return {...message,season:signal.season||null,deliveredWeek:signal.deliveredWeek||null,time:signal.time||"",dayIndex:signal.dayIndex||message.dayIndex};
}

export function createClubCommunicationTimeline(context = {}) {
  const day = currentDayIndex(context);
  const readIds = new Set(asArray(context?.readMessageIds));
  const messages = [matchReviewMessage(context, readIds)];

  asArray(context?.inboxSignals)
    .forEach((signal, index) => messages.push({...existingSignalMessage(signal, context, readIds, index),season:signal.season||null,time:signal.time||""}));

  if (day >= 3) {
    messages.push(conditionMessage(context, readIds), trainingMessage(context, readIds));
  }
  if (day >= 5) {
    messages.push(opponentMessage(context, readIds), pressMessage(context, readIds));
  }
  if (day >= 7) {
    const postMatch = postMatchMessage(context, readIds);
    if (postMatch) messages.push(postMatch);
  }

  return {
    version: CLUB_COMMUNICATION_VERSION,
    week: Math.max(1, Math.round(number(context?.week, 1))),
    messages: messages
      .filter((message) => message?.id && message.dayIndex <= day)
      .sort((a, b) => a.dayIndex - b.dayIndex || a.time.localeCompare(b.time) || a.id.localeCompare(b.id))
  };
}

export function getClubCommunicationMessage(timeline, messageId) {
  return asArray(timeline?.messages).find((message) => message.id === messageId) || null;
}
