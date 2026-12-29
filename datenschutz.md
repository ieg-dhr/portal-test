---
layout: page
title: Datenschutz
permalink: /datenschutz/
description: "Welche Daten bei der Quellensuche an GitHub, Cloudflare, lobid-gnd und die abgefragten Portale gehen und welche Rechte Sie haben."
---

# Datenschutzerklärung

Diese Erklärung gilt für die Quellensuche. Für die Website des IEG unter www.ieg-mainz.de gilt deren eigene [Datenschutzerklärung](https://www.ieg-mainz.de/datenschutzerklaerung/).

## Kurz gefasst

Die Quellensuche setzt keine Cookies, speichert nichts in Ihrem Browser, zählt keine Besuche und bindet weder Videos noch Karten oder Dienste sozialer Netzwerke ein. Außer der Suche selbst gibt es keine Formulare und keine Anmeldung. Personenbezogen ist nur, was bei jeder Verbindung im Internet anfällt: Ihre IP-Adresse, zusammen mit der aufgerufenen Adresse und Ihrer Suchanfrage. Diese Angaben erhalten die unten genannten Dienste. Das IEG selbst speichert keine Daten über die Nutzung der Seite.

## Verantwortliche Stelle

Leibniz-Institut für Europäische Geschichte (IEG)  
Alte Universitätsstraße 19  
55116 Mainz

Das IEG ist eine Stiftung des öffentlichen Rechts nach Landesrecht Rheinland-Pfalz. Weitere Kontaktangaben stehen im [Impressum]({{ '/impressum/' | relative_url }}).

## Datenschutzbeauftragter

Bei Fragen zum Datenschutz: [datenschutz@ieg-mainz.de](mailto:datenschutz@ieg-mainz.de)

## Welche Daten wohin gehen

### Aufruf der Seite: GitHub Pages

Die Seite liegt auf GitHub Pages, einem Dienst der GitHub, Inc. (USA). Beim Aufruf übermittelt Ihr Browser technisch notwendige Angaben an GitHub, darunter Ihre IP-Adresse und die aufgerufene Adresse. Nach einer Suche steht der Suchbegriff in dieser Adresse, er erreicht GitHub also mit, sobald Sie eine Suche aufrufen oder neu laden. GitHub protokolliert die IP-Adresse nach eigenen Angaben zu Sicherheitszwecken ([Angaben von GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)). Das IEG hat auf diese Protokolle keinen Zugriff.

### Suche: Anfragen direkt an die Portale

Bei einer Suche schickt Ihr Browser die Suchanfrage direkt an die Schnittstellen dieser Portale:

- Deutsche Digitale Bibliothek (auch für Archivportal-D und Deutsches Zeitungsportal)
- Culture Knowledge Graph von NFDI4Culture
- correspSearch (Berlin-Brandenburgische Akademie der Wissenschaften); hier geht statt des Suchbegriffs die GND-Nummer der gewählten oder vorgeschlagenen Personen bzw. die GeoNames-Kennung eines gewählten Orts an den Dienst
- EGO \| Europäische Geschichte Online (IEG), sofern unter „Quellen“ ausgewählt
- Europäische Religionsfrieden Digital (Server der Universitäts- und Landesbibliothek Darmstadt)
- Rijksmuseum Amsterdam
- Europeana (Europeana Foundation, Den Haag), aber nur für Vorschaubilder direkt; die Suche selbst geht über den Proxy (siehe unten)
- DataCite (DataCite e. V., Hannover) für die Forschungsdaten

Die Portale erhalten dabei Ihre IP-Adresse und die Suchanfrage, wie bei einem Besuch ihrer Websites. Für diese Verarbeitung sind sie selbst verantwortlich; es gelten ihre Datenschutzerklärungen. Als Herkunft (Referrer) teilt Ihr Browser ihnen nur die Adresse dieser Website mit, nicht die vollständige Adresse Ihrer Suche.

### Suche über den Proxy bei Cloudflare

Kalliope, RADAR4Memory, die Europäischen Friedensverträge und die Sozinianischen Briefwechsel erlauben keine Abfragen direkt aus dem Browser; Europeana verlangt einen Schlüssel, der nicht in der Website stehen soll. Diese Anfragen gehen deshalb an einen Proxy, einen Cloudflare Worker, der sie weiterreicht. Dabei verarbeitet Cloudflare, Inc. (USA) in seinen Rechenzentren in Europa und den USA Ihre IP-Adresse und, bei Kalliope, RADAR4Memory, Europeana und den Sozinianischen Briefwechseln, die Suchanfrage ([Datenschutzerklärung von Cloudflare](https://www.cloudflare.com/privacypolicy/)). Bei den Friedensverträgen lädt der Proxy nur die Datendatei mit allen Verträgen; gesucht wird darin allein in Ihrem Browser, die Suchanfrage verlässt ihn nicht. Der Proxy reicht Ihre IP-Adresse nicht an die Portale weiter und legt keine Protokolle an. Zum Schutz vor Überlastung zählt er mit einer Funktion von Cloudflare, wie viele Anfragen innerhalb einer Minute von einer IP-Adresse kommen, und weist weitere vorübergehend ab. Die Antworten von Kalliope, RADAR4Memory, Europeana und den Sozinianischen Briefwechseln hält Cloudflare eine Stunde im Zwischenspeicher, ohne Ihre IP-Adresse.

### Vorschläge aus der GND: lobid-gnd

Ab drei eingegebenen Zeichen fragt die Seite Vorschläge aus der Gemeinsamen Normdatei bei lobid-gnd ab, einem Dienst des Hochschulbibliothekszentrums des Landes Nordrhein-Westfalen (hbz) in Köln. lobid-gnd erhält dabei Ihre IP-Adresse und den eingegebenen Text, bei einem gewählten Vorschlag auch dessen GND-Nummer. Ist correspSearch ausgewählt und kein GND-Datensatz gewählt, fragt die Seite bei einer Suche außerdem den Suchbegriff bei lobid-gnd ab, um Personen mit Briefen vorzuschlagen.

### Vorschaubilder und Links

Vorschaubilder lädt Ihr Browser von den Bildservern der jeweiligen Einrichtungen; diese erhalten Ihre IP-Adresse, aber keine Herkunftsangabe. Ein Klick auf einen Treffer öffnet das Ursprungsportal; dort gilt dessen Datenschutzerklärung.

Die Schriften liegen auf dem Server dieser Seite; es werden keine Schriften- oder Skriptdienste Dritter eingebunden.

## Rechtsgrundlage

Die Verarbeitung ist erforderlich, um die Quellensuche als Rechercheangebot des IEG bereitzustellen. Rechtsgrundlage ist Art. 6 Abs. 1 Unterabs. 1 lit. e, Abs. 3 DSGVO in Verbindung mit § 3 Landesdatenschutzgesetz Rheinland-Pfalz.

## Übermittlung in die USA

GitHub, Inc. und Cloudflare, Inc. haben ihren Sitz in den USA und sind nach dem EU-U.S. Data Privacy Framework zertifiziert. Für Übermittlungen an sie gilt damit der Angemessenheitsbeschluss der Europäischen Kommission (Art. 45 DSGVO).

## Speicherdauer

Das IEG speichert keine Daten über die Nutzung der Seite. Wie lange GitHub, Cloudflare, lobid-gnd und die Portale ihre Protokolle aufbewahren, legen diese selbst fest; der Zwischenspeicher des Proxys hält Antworten eine Stunde.

## Verschlüsselung

Alle Verbindungen der Seite, auch die Anfragen an die Portale, laufen verschlüsselt über HTTPS.

## Ihre Rechte

Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17) und Einschränkung der Verarbeitung (Art. 18) sowie das Recht, der Verarbeitung aus Gründen, die sich aus Ihrer besonderen Situation ergeben, zu widersprechen (Art. 21). Wenden Sie sich dafür an den Datenschutzbeauftragten des IEG.

Sie können sich außerdem bei der zuständigen Aufsichtsbehörde beschweren: Der Landesbeauftragte für den Datenschutz und die Informationsfreiheit Rheinland-Pfalz, Hintere Bleiche 34, 55116 Mainz, [www.datenschutz.rlp.de](https://www.datenschutz.rlp.de).

Stand: Dezember 2026
