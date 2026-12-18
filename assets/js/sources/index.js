// Verzeichnis aller Quellen-Adapter. Eine neue Quelle braucht nur ein Objekt
// mit id, name, short, description, homepage, options, portalUrl() und search()
// (siehe README) und einen Eintrag hier sowie in _data/sources.yml.
// Die Reihenfolge auf der Seite bestimmt _data/sources.yml.

import { ddbSource, apdSource } from './ddb.js';
import { ckgSource } from './ckg.js';
import { correspsearchSource } from './correspsearch.js';
import { dataciteSource } from './datacite.js';
import { egoSource } from './ego.js';
import { euredSource } from './eured.js';
import { europeanaSource } from './europeana.js';
import { friverSource } from './friedensvertraege.js';
import { kalliopeSource } from './kalliope.js';
import { radar4memorySource } from './radar4memory.js';
import { rijksmuseumSource } from './rijksmuseum.js';
import { sozinianerSource } from './sozinianer.js';
import { zeitungsportalSource } from './zeitungsportal.js';

export const allSources = [
  apdSource,
  ckgSource,
  correspsearchSource,
  dataciteSource,
  ddbSource,
  egoSource,
  euredSource,
  europeanaSource,
  friverSource,
  kalliopeSource,
  radar4memorySource,
  rijksmuseumSource,
  sozinianerSource,
  zeitungsportalSource,
];
