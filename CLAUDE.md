# Brume

Jeu Android d'exploration à pied : la carte est couverte d'une brume verte qui se dissipe là où l'on marche.
Tout est gratuit et libre (aucune clé d'API).

## Ce que fait l'appli
- Carte 3D inclinable (MapLibre GL + tuiles OpenFreeMap), brume verte translucide dessinée à chaque image (`drawFog`, évènement `render`).
- Cases de brume de 0,0002° (≈ 22,3 m), rayon dévoilé 40 m, surface affichée en m².
- Lieux mystère « ? » (OpenStreetMap via Overpass) : énigmes variées (3–4 formulations par type, choisies selon le lieu ; RIDDLES), bouton Itinéraire (Google Maps à pied, ouvert seulement au toucher), chaud/froid selon la distance, rareté, âge, altitude. Découverte à moins de 40 m. Catégories : Histoire, Paysages et panoramas, Culture.
- Randonnées (fiche courte en bas d'écran, glisser le trait vers le bas pour fermer, tracé cadré au-dessus ; photos préchargées ; chargées dès le zoom 10,5 n'importe où, rayon jusqu'à 15 km) : fiches officielles **Geotrek** (Écrins, Alpes-de-Haute-Provence, Livradois-Forez, Cévennes, Vanoise, Loire-Atlantique, Grands Causses, Forêts ; sans étapes d'itinérance, ≤ 30 km), **SuisseMobile** « La Suisse à pied » en Suisse (geo.admin.ch, étapes et itinéraires locaux 2–35 km), ailleurs **Waymarked Trails** (boucles nommées de 1,5 à 25 km, allers vers un but 3–20 km ; zone dense redécoupée en 4) ; SuisseMobile redécoupé en 4 si 50 réponses. Difficulté : une échelle en 4 niveaux (Facile/Moyenne/Difficile/Très difficile) + jauge. D+ Open-Meteo, durée DIN 33466 si non fournie.
- Circuits officiels en données ouvertes (France) : `tools/build_randos.py` + `.github/workflows/randos.yml` (chaque lundi) rassemblent les jeux data.gouv.fr (PDIPR des départements, parcs, communes : GeoJSON/JSON/zip/gpkg/kml), regroupés par nom, 1,5–40 km, tuiles de 0,5° sur la branche `randos` ; l'appli les lit (fetchOpenData, raw.githubusercontent.com) avant Waymarked et retire les doublons OSM ; lien vers la fiche ou la page data.gouv.fr.
- D+ : Open-Meteo, sinon altitudes lues dans les tuiles Terrain Tiles (terrarium z12, demElevations).
- Photos de randos : carrousel ; recherche immédiate (départ/milieu/arrivée) puis points de vue et sommet, requêtes Commons en parallèle et mémorisées (nearCached).
- Personnages : 10 SVG dessinés (AV_SVG), animés en CSS ; succès avec icônes SVG (ACH_ICON) ; aucun emoji affiché.
- Panneaux sans backdrop-filter (fluidité).
- Pas et distance : micro-sauts GPS filtrés (seuil ≈ 0,8 × précision, 4–25 m ; > 16 km/h « à pied » = saut ignoré). Surface : m² puis km².
- Découverte des lieux : rayon selon le lieu (40 m petit lieu, 55 m nature, 70 m Wikipédia, 90 m parc/château) + moitié de la précision GPS (25 m max), vérifiée aussi à l'arrêt et dès que des lieux se chargent.
- Courses : parcours de course, parcours sportifs, pistes d'athlétisme d'OpenStreetMap (aucun site de course n'a d'API ouverte), lien vers la page OSM.
- Bouton Partager (menu Android) vers la page source. Tracé dessiné au-dessus de la brume.
- Mode à deux (Réglages) : deux explorateurs côte à côte avec un cœur, coins mignons « ♥ » (catégorie love : belvédères, jardins, roseraies, ponts aux cadenas, pâtisseries/salons de thé/glaciers indépendants, pontons, phares, plages, manèges… via Overpass, fetchLove/ensureLove, zones areas.d).
- Fluidité en dézoom : brume « vue très éloignée » (case < 1,5 px) dessinée par paquet de 8×8 cases (un quadrilatère, opacité selon la part dévoilée), index de brume mis à jour au fil des pas (plus reconstruit), relief coupé sous le zoom 11 et remis au-dessus de 11,6 (lowZoomRelief), regroupement des randos par grille.
- Fluidité : épingles jamais cachées par le relief (Marker._updateOpacity neutralisé : MapLibre faisait un readPixels par épingle toutes les 100 ms, gros ralentissement), aucune conversion écran→lieu avec relief (flatPoint) ; brume à résolution 1×, index spatial par paquets de 8×8 cases (fogIndex), carte pixelRatio ≤ 2 ; relief 3D (Terrain Tiles) coupé automatiquement si < 10 images/s.
- Vue satellite (bouton satellite + Calques → Plan/Satellite) : IGN ortho (France), swisstopo SWISSIMAGE (Suisse), EOX Sentinel-2 cloudless 2016 ailleurs ; aplats masqués, routes estompées.
- Défis du jour (Journées) : 3 défis tirés selon la date (surface, distance, lieux, pas ; 3 niveaux), 60 pts chacun (prefs.quests), toast à la réussite.
- Aller voir ailleurs (loupe) : recherche Nominatim à la validation (pas d'autocomplétion), la carte s'y rend et charge randos et lieux.
- Jeu : 18 succès (Carnet → Succès, toast au déblocage), série de jours (≥ 1 000 pas ou 700 m), flèche au bord de l'écran vers le lieu mystère le plus proche (< 3 km), gerbe de lumière à chaque découverte.
- Neige au sol (Calques, optionnel) : NASA GIBS MODIS NDSI (Terra + Aqua, 4 derniers jours, nuages comblés), PNG indexés décodés (pngIndexed, NDSI_LUT). Zoom ≥ 8 : limite de la neige calculée par blocs ≈ 7 km contre le relief Terrain Tiles (snowZ8) puis neige dessinée au relief (snowTile, protocole « neige://dem »), zoom < 8 : satellite recoloré (« neige://sat »). Couleurs dans l'esprit du radar de pluie (bleu clair → violet selon la couverture), opacité 0,62, légende #snowbar ; « neige ici » (hauteur + chute prévue 12 h, Open-Meteo) dans la barre météo.
- Météo (Calques → Pluie et neige en direct, optionnel) : radar EUMETNET OPERA via LibreWXR (CC BY 4.0, 1 h passée + 1 h de prévision), RainViewer en secours (zoom 7), animation + curseur, légende d'intensité (Universal Blue), « pluie ici » au quart d'heure sur 2 h (Open-Meteo minutely_15, 8 s) avec secours radar (pixel de l'image radar à notre position → dBZ → mm/h, maintenant + 1 h) ; brume atténuée quand la météo est affichée.
- Carte de nuit (Réglages : auto/jour/nuit) : voile sombre sous les noms quand le soleil est à moins de −4° (calcul astronomique local), pas en satellite.
- Lieux regroupés en bulles « 12 ? » sous le zoom 15,3 (touche = zoom). Alertes au-dessus du bandeau quand une fenêtre est ouverte.
- Filtre de longueur des randos (Calques : toutes, < 8 km, 8–15 km, > 15 km). Alerte pluie < 45 min (une fois par heure, calque météo actif).
- Calques cochables : lieux mystère, découverts, histoire, panoramas, culture, randos, courses.
- 10 explorateurs animés (Réglages → Mon explorateur), cône de direction du regard (boussole du téléphone, sinon sens de la marche).
- Statistiques (Carnet → Régions) : cases regroupées en zones de 0,02° (≈ 2 km), chaque zone localisée une fois via Nominatim (OSM, 1 req/s, cache `geo`), arbre pays → région → département/district → commune avec surface, lieux découverts et barres ; dépliable.
- Podomètre (capteur TYPE_STEP_COUNTER), journées avec graphique 7 jours.
- Arrière-plan : service de premier plan GPS (`LocationService.kt`) avec notification ; points rejoués au retour (`window.brumeBackground`) : fichier lu hors de l'écran et envoyé par paquets de 2 000, rejoués par tranches de ~20 ms sans bloquer (une seule image redessinée à la fin) (replayBackground, lieux vérifiés tous les 15 m ensuite), GPS en direct mis de côté pendant ce temps. Anti-gel : sauvegarde immédiate en arrière-plan, cases réécrites seulement si elles ont changé, rechargement si le contexte WebGL est perdu, caméra MapLibre protégée (Transform._calcMatrices : taille d'écran nulle ou valeur non finie au retour → dernière caméra gardée, plus d'erreur « failed to invert matrix »), map.resize() 400 ms après le retour, page rechargée si muette 20 s au retour, moteur web relancé s'il ne répond plus ~15 s (API 29+).
- Ouverture : le nom « Brume » et une brume qui s'écarte (animation seulement).
- Modes de déplacement auto (vitesse sur 15–45 s, confirmée 20 s) : à pied < 12 km/h (40 m, tout compte), vélo 12–30 (60 m, demi-points), véhicule 30–130 (120 m, brume seulement éclaircie, ni lieux ni points ni alertes), train > 130 (rien). Forçable dans Réglages.
- Lieux : chargés pour la zone visible à l'écran (scanView, rayon 300 m–3 km, zones mémorisées), 100 max par zone du centre vers l'extérieur ; Overpass (serveurs européens en parallèle, 15 s) puis repli/complément Wikipédia (réponse Overpass vide avec remarque d'erreur = échec, autre serveur ; zone vide jamais mémorisée, réessai 10 min ; Calques → « Pas de lieux ici ? Rechercher » efface les zones mémorisées autour) ; randos et courses idem (rayon 2,5–8 km). Lieux découverts avec extrait et photo Wikipédia.
- Sécurité : CSP stricte (liste blanche de serveurs), WebView sans accès fichiers, navigation verrouillée, pont natif filtré, aucun CDN ni Google (MapLibre et polices via npm intégrés à l'APK), pas de sauvegarde cloud, APK release toujours signé avec `app/brume.keystore` (clé fixe dans le dépôt, comme Carbubu, choix de l'utilisateur : mises à jour par-dessus sans perte ; contrepartie : dépôt public, quelqu'un pourrait signer une fausse version).
- Mises à jour : versionCode = numéro de compilation GitHub, date de compilation injectée (__BRUME_BUILD__) ; l'appli compare avec la release « latest » (api.github.com, toutes les 12 h) et propose de télécharger la nouvelle version. Données gardées car toutes les APK sont signées avec la même clé (app/brume.keystore).
- Sauvegarde automatique : Téléchargements/Brume/brume-auto.json (MediaStore, Android 10+, toutes les 6 h et à la mise en arrière-plan) ; nouvelle installation vide → toast pour restaurer.
- Icône adaptative : ciel de nuit dégradé (ic_brume_bg), montagnes dans la brume sous la lune, sentier et explorateur lumineux (ic_brume_fg), version monochrome (ic_brume_mono).

## Fichiers
- `app/src/main/assets/index.html` : tout le jeu (HTML/CSS/JS).
- `app/src/main/java/fr/brume/app/MainActivity.kt` : WebView, GPS, boussole, podomètre, partage, pont `window.BrumeNative`.
- `app/src/main/java/fr/brume/app/LocationService.kt` : exploration en arrière-plan.
- `.github/workflows/build-apk.yml` : compile à chaque push sur `main`, publie `Brume.apk` (release `latest` + branche `apk`).
- `.github/workflows/emu.yml` + `tests/emu-probe.sh/.js` : téléphone virtuel piloté par DevTools (APK compilé avec -PbrumeDevtools, jamais l'APK publié) : images/s, profil CPU, randos en France ; résultats sur la branche `emu-results`.
- `.github/workflows/test.yml` : tests **uniquement sur demande** (navigateur + téléphone virtuel Android 14), résultats et captures sur la branche `test-results`.

## Préférences de l'utilisateur
- Répondre en français, court, avec des liens.
- Style : brume verte légère (pas de nuages blancs sur la carte, pas de gaz toxique), sobre mais joli ; liberté totale pour améliorer l'esthétique.
- Ne lancer les tests que quand il le demande.
- Randos : lien direct vers le site source (jamais Google comme source). Google Maps seulement pour le bouton Itinéraire demandé.
- Vérifier orthographe, syntaxe et véracité de tous les textes de l'appli.
- Outils gratuits et libres uniquement.

## Lien de téléchargement
https://github.com/timo12000-hub/brume/releases/download/latest/Brume.apk
