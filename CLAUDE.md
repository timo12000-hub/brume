# Brume

Jeu Android d'exploration à pied : la carte est couverte d'une brume verte qui se dissipe là où l'on marche.
Tout est gratuit et libre (aucune clé d'API).

## Ce que fait l'appli
- Carte 3D inclinable (MapLibre GL + tuiles OpenFreeMap), brume verte translucide dessinée à chaque image (`drawFog`, évènement `render`).
- Cases de brume de 0,0002° (≈ 22,3 m), rayon dévoilé 40 m, surface affichée en m².
- Lieux mystère « ? » (OpenStreetMap via Overpass) : énigme selon le type, chaud/froid selon la distance, rareté, âge, altitude. Découverte à moins de 40 m. Catégories : Histoire, Paysages et panoramas, Culture.
- Randonnées : une seule source, **Waymarked Trails** (`/api/v1/list/by_area` en EPSG:3857, `/details/relation/{id}`). Difficulté = échelle CAS T1–T6 lue sur les sentiers ; sinon « difficulté estimée ». D+ calculé sur le tracé avec Open-Meteo (Waymarked ne le fournit pas), durée DIN 33466. Photo de point de vue : Wikimedia Commons à moins de 2 km du point culminant.
- Courses : parcours de course, parcours sportifs, pistes d'athlétisme d'OpenStreetMap (aucun site de course n'a d'API ouverte), lien vers la page OSM.
- Bouton Partager (menu Android) vers la page source. Tracé dessiné au-dessus de la brume.
- Calques cochables : lieux mystère, découverts, histoire, panoramas, culture, randos, courses.
- 10 explorateurs animés (Réglages → Mon explorateur), cône de direction du regard (boussole du téléphone, sinon sens de la marche).
- Podomètre (capteur TYPE_STEP_COUNTER), journées avec graphique 7 jours.
- Arrière-plan : service de premier plan GPS (`LocationService.kt`) avec notification ; points rejoués au retour (`window.brumeBackground`).
- Ouverture : le nom « Brume » et une brume qui s'écarte (animation seulement).

## Fichiers
- `app/src/main/assets/index.html` : tout le jeu (HTML/CSS/JS).
- `app/src/main/java/fr/brume/app/MainActivity.kt` : WebView, GPS, boussole, podomètre, partage, pont `window.BrumeNative`.
- `app/src/main/java/fr/brume/app/LocationService.kt` : exploration en arrière-plan.
- `.github/workflows/build-apk.yml` : compile à chaque push sur `main`, publie `Brume.apk` (release `latest` + branche `apk`).
- `.github/workflows/test.yml` : tests **uniquement sur demande** (navigateur + téléphone virtuel Android 14), résultats et captures sur la branche `test-results`.

## Préférences de l'utilisateur
- Répondre en français, court, avec des liens.
- Style : brume verte légère (pas de nuages blancs sur la carte, pas de gaz toxique), sobre mais joli ; liberté totale pour améliorer l'esthétique.
- Ne lancer les tests que quand il le demande.
- Une seule source pour les randos, lien direct vers le site (jamais Google).
- Vérifier orthographe, syntaxe et véracité de tous les textes de l'appli.
- Outils gratuits et libres uniquement.

## Lien de téléchargement
https://github.com/timo12000-hub/brume/releases/download/latest/Brume.apk
