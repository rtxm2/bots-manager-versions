# Bots Manager

Pilotez jusqu'à 64 bots Minecraft Java (comptes hors ligne) depuis une seule fenêtre Windows.

## [⬇ Télécharger l'installeur](https://github.com/rtxm2/bots-manager-versions/releases/latest/download/Installeur.Bots.Manager.exe)

Pour Windows 10 et 11, en 64 bits. Aucun droit d'administrateur n'est demandé.

## Installer

1. Téléchargez l'installeur et ouvrez-le.
2. Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur **Informations complémentaires**, puis **Exécuter quand même**. Ce message apparaît parce que le programme n'a pas de signature payante.
3. Cliquez sur **Ouvrir Bots Manager** à la fin : le launcher télécharge l'application (environ 11 Mo) et l'ouvre.

Ensuite, passez par le raccourci **Bots Manager**, sur le Bureau ou dans le menu Démarrer.

## Piloter les bots depuis un téléphone

Le PC doit rester allumé, avec Bots Manager ouvert. Dans ses **Paramètres**, cochez **Piloter les bots depuis mon téléphone**.

**iPhone**

1. Ouvrez <https://rtxm2.github.io/bots-manager-versions/> dans Safari, puis **Partager** et **Sur l'écran d'accueil**.
2. Ouvrez l'icône **Bots Manager**.
3. Sur le PC, choisissez **Appairer à distance ou un iPhone** et saisissez le code sur l'iPhone.

L'application iPhone se met à jour toute seule, à chaque ouverture.

**Android** : installez [Bots.Manager.apk](https://github.com/rtxm2/bots-manager-versions/releases/latest/download/Bots.Manager.apk), puis **Appairer un téléphone** sur le PC. Pour une nouvelle version, installez le nouveau fichier par-dessus.

## Mises à jour

Elles sont automatiques. À chaque ouverture, le launcher cherche la dernière version, la télécharge si besoin et vérifie le fichier reçu avant de l'installer. Sans Internet, la version déjà installée s'ouvre.

Si l'application est déjà ouverte, fermez-la, puis relancez-la par le raccourci pour recevoir la mise à jour.

## Ce que fait l'application

- **Bots** : ajout, groupes, connexion étalée dans le temps, reconnexion automatique, connexion à l'ouverture en option.
- **Profils de serveur** : `/register`, `/login` et commandes de départ propres à chaque serveur.
- **Déplacements** : au clavier, vers un bot ou vers des coordonnées, avec réglage du regard.
- **Séquences** : un éditeur à blocs pour automatiser des actions, avec conditions, boucles et variables.
- **Suivi** : chat, inventaires, clés, argent, points et joueurs en ligne.

Utilisez-la uniquement sur des serveurs où vous avez le droit de faire jouer des bots.

## Vos données

Vos bots, mots de passe et réglages restent sur votre PC, dans un fichier chiffré par Windows. Le launcher ne les envoie nulle part, et ils ne passent pas d'un PC à l'autre.

Pour les emporter sur un autre PC, ouvrez la page des bots, partie **Sauvegarde : bots et séquences**, puis **Exporter tout**. Ce fichier contient les mots de passe **en clair** : ne le partagez pas.

## Désinstaller

Dans les Paramètres de Windows, rubrique **Applications**, choisissez **Bots Manager (launcher)**. Vos bots et réglages sont conservés.

## En cas de problème

| Message ou situation | Que faire |
|---|---|
| « Bots Manager est déjà ouvert » | Fermez l'application, puis cliquez sur **Réessayer**. |
| « Impossible de télécharger Bots Manager » | Vérifiez votre connexion Internet, puis cliquez sur **Réessayer**. |
| « Il manque WebView2 » | Installez le composant Microsoft dont le téléchargement s'ouvre, puis cliquez sur **Réessayer**. |

## Les autres fichiers

Dans les [versions publiées](https://github.com/rtxm2/bots-manager-versions/releases), seul `Installeur.Bots.Manager.exe` est à télécharger sur un PC (et `Bots.Manager.apk` sur un téléphone Android). Les autres fichiers servent au launcher. Ce dépôt ne contient pas le code source.
