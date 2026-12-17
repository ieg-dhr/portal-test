// Gemeinsame Eingrenzungen für alle Quellen: Suchfeld, „nur mit Digitalisat“
// und eine gewählte GND-Person bzw. ein GND-Ort.
//
// Jeder Adapter beschreibt in `support`, was er davon umsetzen kann:
//   support: {
//     fields:  { title: true, person: true, place: true },  // fehlt ein Feld: Suche überall
//     digital: 'filter' | 'all',                            // 'all': alles ist digitalisiert
//     duplicates: { of: 'apd', option: 'archiv', … },       // Teil des Bestands, den eine andere
//   }                                                       // Quelle ebenfalls zeigt
// Ist die andere Quelle ausgewählt, bekommt der Adapter global.dedupe = 'apd'
// und blendet diesen Teil aus (sofern die Nutzerin ihn nicht mit „Hier auch zeigen“,
// also der Option `option`, wieder einblendet). Die Zahl des Ausgeblendeten gibt der
// Adapter als `hidden` zurück; die Seite zeigt sie im Abschnitt (Text aus
// `hiddenText(n)` bzw. `shownText`), als schraffierte Verlängerung in „Treffer je
// Quelle“ und als Zusatz `badge` im Quellenschalter („ohne Archivgut“).
// Hier wird je Quelle entschieden, was der Adapter bekommt und welche Hinweise
// die Seite dazu anzeigt. So verhalten sich alle Quellen gleich.

export const FIELDS = [
  ['all', 'überall'],
  ['title', 'Titel'],
  ['person', 'Person'],
  ['place', 'Ort'],
];

const fieldLabel = (key) => FIELDS.find(([k]) => k === key)?.[1] || key;

export const isField = (v) => FIELDS.some(([k]) => k === v);

/**
 * Plan für eine Quelle.
 * @returns {{ skip: boolean, notices: string[], global: { field, digital, digitalRequested, entity, dedupe } }}
 */
export function planFor(src, scope) {
  const support = src.support || {};
  const notices = [];
  const global = { field: 'all', digital: false, digitalRequested: !!scope.digital, entity: scope.entity || null, dedupe: null };

  const dup = support.duplicates;
  if (dup && dup.of !== src.id && scope.active?.includes(dup.of)) global.dedupe = dup.of;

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
