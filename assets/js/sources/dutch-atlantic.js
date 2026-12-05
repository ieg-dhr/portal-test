// Dutch Atlantic Sources (https://dutchatlanticsources.com/en)
// Transkribierte Quellen der Westindischen Compagnie, 1600–1675.
//
// Die Website bietet keine Schnittstelle, die eine fremde Website aus dem
// Browser abfragen kann: Weder die interne Such-API noch der für KI-Agenten
// gedachte Endpunkt /.well-known/search senden CORS-Header, und laut FAQ ist
// automatisiertes Auslesen der Website nicht erlaubt. Für KI-Werkzeuge gibt es
// einen MCP-Server (https://mcp.dutchatlanticsources.com/mcp).
// Die Quellensuche verlinkt deshalb auf die Suchseiten des Projekts.

const BASE = 'https://dutchatlanticsources.com/en';

const transcriptionsUrl = (q) => `${BASE}/search-transcriptions?${new URLSearchParams({ keywords: q })}`;
const metadataUrl = (q) => `${BASE}/search-database?${new URLSearchParams({ query: q })}`;

export const dutchAtlanticSource = {
  id: 'das',
  name: 'Dutch Atlantic Sources',
  short: 'Dutch Atlantic',
  description: 'Transkribierte Quellen der Westindischen Compagnie zu Neu-Niederland und Niederländisch-Brasilien, 1600 bis 1675.',
  homepage: `${BASE}`,
  dateSupport: 'none',
  options: [],

  portalUrl: transcriptionsUrl,

  async search({ q }) {
    return {
      total: null,
      items: [],
      cursor: null,
      status: 'linkout',
      notice: 'Dutch Atlantic Sources lässt sich nicht direkt von dieser Seite aus abfragen. Die Suche öffnet sich deshalb im Portal. Die Quellen sind überwiegend auf Niederländisch des 17. Jahrhunderts; die Volltextsuche dort gleicht abweichende Schreibweisen auf Wunsch aus.',
      links: [
        { label: `„${q}“ in den Transkriptionen suchen`, url: transcriptionsUrl(q) },
        { label: `„${q}“ in Personen, Orten und Dokumenten suchen`, url: metadataUrl(q) },
      ],
    };
  },
};
