// Verzeichnis aller Quellen-Adapter. Eine neue Quelle braucht nur ein Objekt
// mit id, name, short, description, homepage, options, portalUrl() und search()
// (siehe README) und einen Eintrag hier sowie in _data/sources.yml.

import { ddbSource, apdSource } from './ddb.js';
import { zeitungsportalSource } from './zeitungsportal.js';
import { ckgSource } from './ckg.js';
import { rijksmuseumSource } from './rijksmuseum.js';
import { friverSource } from './friedensvertraege.js';
import { dutchAtlanticSource } from './dutch-atlantic.js';
import { kalliopeSource } from './kalliope.js';
import { egoSource } from './ego.js';

export const allSources = [
  ddbSource,
  apdSource,
  kalliopeSource,
  zeitungsportalSource,
  ckgSource,
  rijksmuseumSource,
  friverSource,
  egoSource,
  dutchAtlanticSource,
];
