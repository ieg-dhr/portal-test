// Gemeinsame Eingrenzungen für alle Quellen: Suchfeld, Art des Materials,
// „nur mit Digitalisat“ und eine gewählte GND-Person bzw. ein GND-Ort.
//
// Jeder Adapter beschreibt in `support`, was er davon umsetzen kann:
//   support: {
//     fields:  { title: true, person: true, place: true },  // fehlt ein Feld: Suche überall
//     digital: 'filter' | 'all',                            // 'all': alles ist digitalisiert
//     genres:  { archiv: 'filter' | 'all' | 'none', … },     // fehlt eine Art: nicht eingrenzbar
//   }
// Hier wird je Quelle entschieden, was der Adapter bekommt und welche Hinweise
// die Seite dazu anzeigt. So verhalten sich alle Quellen gleich.

export const FIELDS = [
  ['all', 'überall'],
  ['title', 'Titel'],
  ['person', 'Person'],
  ['place', 'Ort'],
];

export const GENRES = [
  ['', 'alle Arten'],
  ['archiv', 'Archivgut'],
  ['schrift', 'Bücher und Schriften'],
  ['bild', 'Bilder'],
  ['objekt', 'Objekte'],
  ['zeitung', 'Zeitungen'],
];

const fieldLabel = (key) => FIELDS.find(([k]) => k === key)?.[1] || key;
const genreLabel = (key) => GENRES.find(([k]) => k === key)?.[1] || key;

export const isField = (v) => FIELDS.some(([k]) => k === v);
export const isGenre = (v) => GENRES.some(([k]) => k === v);

/**
 * Plan für eine Quelle.
 * @returns {{ skip: boolean, notices: string[], global: { field, genre, digital, entity } }}
 */
export function planFor(src, scope) {
  const support = src.support || {};
  const notices = [];
  const global = { field: 'all', genre: '', digital: false, digitalRequested: !!scope.digital, entity: scope.entity || null };

  if (scope.genre) {
    const g = support.genres?.[scope.genre];
    if (g === 'none') {
      return {
        skip: true,
        notices: [`Nicht durchsucht: Unter „${genreLabel(scope.genre)}“ hat diese Quelle nichts. Mit „alle Arten“ erscheint sie wieder.`],
        global,
      };
    }
    if (g === 'filter') global.genre = scope.genre;
    else if (g !== 'all') notices.push(`Die Art „${genreLabel(scope.genre)}“ lässt sich hier nicht eingrenzen; es erscheinen alle Treffer.`);
  }

  if (scope.digital) {
    if (support.digital === 'filter') global.digital = true;
    else if (support.digital !== 'all') notices.push('„Nur mit Digitalisat“ lässt sich hier nicht anwenden.');
  }

  if (scope.field && scope.field !== 'all') {
    if (support.fields?.[scope.field]) global.field = scope.field;
    else notices.push(`Eine Suche nur im Feld „${fieldLabel(scope.field)}“ gibt es hier nicht; gesucht wird überall.`);
  }

  return { skip: false, notices, global };
}
