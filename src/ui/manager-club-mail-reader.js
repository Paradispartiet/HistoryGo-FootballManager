import { buildMailSenderProfile, buildMailReportAttachments, buildPriorMailContext } from "../football-mail-report-presentation.js";
// Shared, side-effect-free DOM construction. Callers own all mutations and routes.
function node(tag, className = "", value) {
  const element=document.createElement(tag);if(className)element.className=className;if(value!==undefined)element.textContent=String(value);return element;
}
function initials(value) {
  return String(value || "K")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("nb-NO"))
    .join("") || "K";
}


export function createClubMailReader(message, options = {}) {
  if (!message) {
    const fallback = node("article", "manager-calendar-message-fallback");
    fallback.append(node("strong", "", "Meldingen finnes ikke lenger"), node("p", "", "Kalenderen er oppdatert fra den aktive manageruka."));
    return fallback;
  }

  const article = node("article", ["manager-club-mail", options.inbox ? "message-card inbox-thread-card" : "", options.inbox && message.source?.kind==="event" ? "inbox-event-card" : ""].filter(Boolean).join(" "));
  article.dataset.read = String(Boolean(message.isRead));
  article.dataset.archived = String(Boolean(message.archived));
  article.dataset.messageId = message.id;
  article.dataset.priority = message.priority || "normal";
  article.dataset.category = message.category || "info";

  const sender = node("header", "manager-club-mail-sender");
  sender.append(node("span", "manager-club-mail-avatar", initials(message.sender?.name)));
  const identity = node("span", "manager-club-mail-identity");
  const profile=buildMailSenderProfile(message.sender);
  const profileDetails=node("details","manager-club-mail-profile");
  const profileSummary=node("summary","manager-club-mail-profile-name",profile.name);
  profileSummary.setAttribute("aria-label","Vis avsenderprofil: "+profile.name);
  profileDetails.append(profileSummary,node("small","",profile.role));
  const profileContent=node("div","manager-club-mail-profile-content");
  profileContent.append(node("p","",profile.kind==="staff"?"Medarbeider registrert som avsender":"Klubbavsender · ingen individuell medarbeider registrert"));
  if(profile.expertise.length){
    profileContent.append(node("strong","","Registrert kompetanse"));
    const skills=node("ul","");for(const skill of profile.expertise)skills.append(node("li","",skill));profileContent.append(skills);
  }
  profileDetails.append(profileContent);identity.append(profileDetails);
  const date = [message.season ? "S"+message.season : "", message.deliveredWeek ? "Uke "+message.deliveredWeek : "", message.deliveredWeek ? ["","Man","Tir","Ons","Tor","Fre","Lør","Søn"][message.dayIndex] : "", message.time || ""].filter(Boolean).join(" · ");
  const time = node("time", "manager-club-mail-time", date);
  sender.append(identity, time);

  const heading = node("div", "manager-club-mail-heading");
  const categoryLabel = message.archived ? "Arkivert" : ({ decision: "Beslutning kreves", advice: "Råd · frivillig oppfølging", info: "Til informasjon" }[message.category] || "Til informasjon");
  const title = node(options.inbox ? "h3" : "h4", "", message.subject);
  if(options.inbox)title.tabIndex=-1;
  heading.append(node("small", "manager-club-mail-category", categoryLabel), title);
  if(!message.body?.length && message.preview) heading.append(node("p","",message.preview));
  article.append(sender, heading);

  const prior=buildPriorMailContext(message,options.previousMessages);
  if(prior.length){
    const context=node("details","manager-club-mail-guidance manager-club-mail-prior");
    context.append(node("summary","","Tidligere i samtalen ("+prior.length+")"));
    for(const item of prior){
      const section=node("div","manager-club-mail-guidance-row");section.dataset.priorMessageId=item.id;
      section.append(node("strong","",`Uke ${item.week} · ${["","Man","Tir","Ons","Tor","Fre","Lør","Søn"][item.day]}`));
      const content=node("div","");content.append(node("strong","",item.subject),node("p","",[item.sender,item.preview].filter(Boolean).join(" · ")));
      if(item.reply)content.append(node("p","","Ditt tidligere svar: "+[item.reply.title,item.reply.body].filter(Boolean).join(" · ")));
      section.append(content);context.append(section);
    }
    article.append(context);
  }

  const copy = node("div", "manager-club-mail-copy");
  (message.body || []).forEach((paragraph) => copy.append(node("p", "", paragraph)));
  article.append(copy);

  if (message.facts?.length) {
    const facts = node("dl", "manager-club-mail-facts");
    message.facts.forEach((fact) => {
      const row = node("div", "manager-club-mail-fact");
      row.append(node("dt", "", fact.label), node("dd", "", fact.value));
      facts.append(row);
    });
    article.append(facts);
  }

  if (message.guidance && Object.values(message.guidance).some(Boolean)) {
    const guidance = node("details", "manager-club-mail-guidance");
    guidance.append(node("summary", "", "Faglig utdyping"));
    [
      ["Situasjonen", message.guidance.situation],
      ["Hva det betyr", message.guidance.meaning],
      ["Managerspørsmålet", message.guidance.question],
      ["Se etter", message.guidance.watch]
    ].filter(([, value]) => value).forEach(([label, value]) => {
      const row = node("div", "manager-club-mail-guidance-row");
      row.append(node("strong", "", label), node("p", "", value));
      guidance.append(row);
    });
    article.append(guidance);
  }

  const reports=buildMailReportAttachments(message);
  if(reports.length){
    const section=node("section","manager-club-mail-attachments");section.setAttribute("aria-label","Rapportvedlegg");
    section.append(node("h5","","Rapportvedlegg"));
    for(const report of reports){
      const details=node("details","manager-club-mail-attachment");details.dataset.attachmentId=report.id;details.dataset.reportType=report.type;
      const summary=node("summary","manager-club-mail-attachment-title",report.title);details.append(summary);
      details.append(node("p","manager-club-mail-attachment-note","Registrerte opplysninger fra meldingen ved levering."));
      if(report.subject)details.append(node("strong","",report.subject));
      const facts=node("dl","manager-club-mail-facts");
      for(const fact of report.facts){const row=node("div","manager-club-mail-fact");row.append(node("dt","",fact.label),node("dd","",fact.value));facts.append(row);}
      if(report.facts.length)details.append(facts);
      for(const paragraph of report.body)details.append(node("p","",paragraph));
      section.append(details);
    }
    article.append(section);
  }
  if (message.playerDialogue?.simulated === true) {
    const conversation=node("section","manager-club-mail-guidance manager-player-dialogue");
    conversation.setAttribute("aria-label","Simulert spillersamtale");
    conversation.dataset.playerId=message.playerDialogue.playerId;
    conversation.append(node("h5","","Spillersamtale · spilldialog"),node("p","","Simulert samtale basert på kampobservasjonen. Ikke et autentisk sitat."),node("strong","",message.playerDialogue.name),node("p","",message.playerDialogue.opening));
    if(message.playerDialogue.response){
      if(message.reply?.title)conversation.append(node("small","","Manager"),node("p","",message.reply.title));
      conversation.append(node("strong","",message.playerDialogue.name),node("p","manager-player-dialogue-response",message.playerDialogue.response));
    }
    article.append(conversation);
  }
  if (message.reply) {
    const reply = node("section", "manager-club-mail-reply");
    reply.append(node("small", "", "Ditt svar"), node("strong", "", message.reply.title), node("p", "", message.reply.body));
    article.append(reply);
  } else if (!message.archived && message.choices?.length && options.onChoice) {
    const choices = node("section", "manager-club-mail-choices");
    choices.append(node("h5", "", message.category === "decision" ? "Ta stilling" : "Valgfri oppfølging"));
    message.choices.forEach((choice) => {
      const button = node("button", "manager-club-mail-choice"+(options.inbox?" inbox-choice-button":""));
      button.type = "button";
      button.dataset.choiceId = choice.id;
      button.append(node("strong", "", choice.label));
      if (choice.description) button.append(node("span", "", choice.description));
      button.addEventListener("click", () => options.onChoice(message, choice));
      choices.append(button);
    });
    article.append(choices);
  }

  const mailLinks = Array.isArray(message.links) && message.links.length
    ? message.links
    : message.action?.target ? [message.action] : [];
  if (mailLinks.length) {
    const links = node("nav", "manager-club-mail-links");
    links.setAttribute("aria-label", "Arbeidslenker fra mailen");
    links.append(node("h5", "", "Gå til arbeidet"));
    mailLinks.forEach((route) => {
      const link = node("a", "manager-club-mail-action", route.label || "Åpne arbeidsflaten");
      link.href = `#${route.target}${route.focusId ? `/${route.focusId}` : ""}`;
      link.dataset.target = route.target;
      if (route.focusId) link.dataset.focusId = route.focusId;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        options.onNavigate?.(route);
      });
      links.append(link);
    });
    article.append(links);
  }

  if (options.onOpenInbox && ["event","static","generated"].includes(message.source?.kind)) {
    const open = node("button", "manager-club-mail-action", "Åpne i innboksen");
    open.type = "button";
    open.addEventListener("click", () => {
      options.onOpenInbox(message);
    });
    article.append(open);
  }
  if(options.onArchive && !message.archived && ["event","static","generated"].includes(message.source?.kind)){
    const archive=node("button","manager-club-mail-action inbox-event-archive-button","Arkiver");archive.type="button";archive.addEventListener("click",()=>options.onArchive(message));article.append(archive);
  }
  return article;
}

