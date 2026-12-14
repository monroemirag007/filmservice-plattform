/**
 * Deutsche Texte – Quelle für alle Übersetzungen. Neue Texte hier anlegen; en.ts muss dieselbe Struktur haben
 * (der Typ `Messages` erzwingt das beim Typecheck).
 * Bisher übersetzt: App-Rahmen (Navigation), Dashboard. Weitere Seiten folgen schrittweise.
 */
export const de = {
  brand: { tagline: "Betriebssystem für Filmprojekte" },
  a11y: { skipToContent: "Zum Inhalt springen", mainNav: "Hauptnavigation", sidebar: "Seitenleiste", stats: "Kennzahlen" },
  nav: {
    dashboard: "Dashboard",
    projects: "Meine Projekte",
    services: "Services",
    providers: "Anbieter",
    inquiries: "Vermittlungen",
    inbox: "Posteingang",
    team: "Unternehmen & Team",
    security: "Sicherheit",
    privacy: "Daten & Datenschutz",
    providerProfile: "Anbieterprofil",
    adminProviders: "Anbieter verwalten (Admin)",
    adminRules: "Regelwerk (Admin)",
    soon: "bald",
    menu: "Menü",
    close: "Schließen",
    company: "Unternehmen",
    switchCompany: "Wechseln",
    role: "Rolle: {role}",
    signOut: "Abmelden",
    language: "Sprache",
  },
  plan: {
    label: "Plan {name}",
    usage: "{n} von {max} aktiven Projekten",
    usageUnlimited: "{n} aktive Projekte",
    atLimit: "Limit erreicht. Schließe oder pausiere ein Projekt, um ein neues zu starten, oder wechsle auf Premium.",
    upgradeSoon: "Premium (bis zu 10 aktive Projekte) folgt mit der Zahlungsabwicklung.",
  },
  dashboard: {
    title: "Dashboard",
    greeting: "Guten Tag, {name}",
    stats: {
      activeProjects: "Aktive Projekte",
      openRequirements: "Offene Anforderungen",
      overdue: "davon überfällig: {n}",
      runningInquiries: "Laufende Vermittlungen",
      waitingForYou: "{n} mit Antwort des Anbieters",
    },
    attention: {
      title: "Fristen und meine Aufgaben",
      hint: "Überfällig, in den nächsten 14 Tagen fällig oder dir zugewiesen.",
      overdue: "überfällig",
      due: "Frist {date}",
      mine: "dir zugewiesen",
      empty: "Nichts drängt. Keine Frist in den nächsten 14 Tagen.",
    },
    nextSteps: {
      title: "Wichtige nächste Schritte",
      hint: "Aus der aktuellen Phase deiner Projekte erkannt. Übernimm sie unter „Anforderungen“.",
      empty: "Alle wichtigen Vorschläge der aktuellen Phasen sind übernommen oder ausgeblendet.",
    },
    inquiries: {
      title: "Laufende Vermittlungen",
      all: "Alle Vermittlungen",
      empty: "Noch keine Anfrage gesendet. Unter „Anforderungen“ → „Anbieter finden“ startest du die erste.",
    },
    projects: {
      title: "Projekte nach Phase",
      all: "Alle Projekte",
      phase: "Phase: {phase}",
      empty: "Noch kein aktives Projekt.",
      create: "Jetzt ein Filmprojekt anlegen",
    },
    onboarding: {
      title: "So startest du mit Cinematic Sense",
      hint: "Vier Schritte vom Projekt zum passenden Anbieter. Erledigtes wird automatisch abgehakt.",
      steps: {
        project: { title: "Filmprojekt anlegen", text: "Art, Länder, Drehorte, Zeitraum und Budgetrahmen erfassen." },
        needs: { title: "Vorschläge übernehmen", text: "Unter „Anforderungen“ die erkannten Bedarfe prüfen und übernehmen." },
        inquiry: { title: "Anbieter anfragen", text: "Passende Anbieter finden und eine Anfrage mit genau deiner Freigabe senden." },
        team: { title: "Team einladen", text: "Kolleginnen und Kollegen einladen und ihnen Rollen im Projekt geben (optional)." },
      },
      done: "erledigt",
      next: "Als Nächstes",
      noRights: "Sobald dich die Projektleitung zu einem Projekt hinzufügt, erscheint es hier.",
    },
    provider: {
      newInquiries: "Neue Anfragen",
      runningInquiries: "Laufende Anfragen",
      closedInquiries: "Abgeschlossen",
      profileTitle: "Dein Anbieterprofil",
      profileMissing: "Du hast noch kein Profil. Lege es an, damit Filmproduktionen dich finden können.",
      profileVisible: "Dein Profil ist für Filmproduktionen sichtbar.",
      profileHidden: "Dein Profil ist noch nicht sichtbar. Cinematic Sense prüft es nach den fünf Verifizierungskriterien.",
      editProfile: "Profil bearbeiten",
      createProfile: "Profil anlegen",
      openInbox: "Zum Posteingang",
      emptyInbox: "Noch keine Anfragen. Sobald eine Produktion dich anfragt, erscheint sie hier.",
    },
  },
};

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof de>;
