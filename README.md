# Bots Manager

Pilotez jusqu'à 64 bots Minecraft Java depuis une seule fenêtre Windows, ou depuis votre téléphone. Comptes hors ligne et comptes Microsoft (premium).

## [⬇ Télécharger l'installeur](https://github.com/rtxm2/bots-manager-versions/releases/latest/download/Installeur.Bots.Manager.exe)

Pour Windows 10 et 11, en 64 bits. Aucun droit d'administrateur n'est demandé.

## Installer

1. Téléchargez l'installeur et ouvrez-le.
2. Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur **Informations complémentaires**, puis **Exécuter quand même**. Ce message apparaît parce que le programme n'a pas de signature payante.
3. Cliquez sur **Ouvrir Bots Manager** à la fin : le launcher télécharge l'application (environ 12 Mo) et l'ouvre.

Ensuite, passez par le raccourci **Bots Manager**, sur le Bureau ou dans le menu Démarrer.

## Piloter les bots depuis un téléphone

Le PC doit rester allumé, avec Bots Manager ouvert. Dans ses **Paramètres**, cochez **Piloter les bots depuis mon téléphone**.

**iPhone**

1. Ouvrez <https://rtxm2.github.io/bots-manager-versions/> dans Safari, puis **Partager** et **Sur l'écran d'accueil**.
2. Ouvrez l'icône **Bots Manager**.
3. Sur le PC, choisissez **Appairer à distance ou un iPhone** et saisissez le code sur l'iPhone.

L'application iPhone se met à jour toute seule, à chaque ouverture.

**Android** (8 ou plus récent)

1. Installez [Bots.Manager.apk](https://github.com/rtxm2/bots-manager-versions/releases/latest/download/Bots.Manager.apk).
2. Sur le PC, choisissez **Appairer un téléphone** si les deux sont sur le même Wi-Fi, sinon **Appairer à distance ou un iPhone**.
3. Saisissez le code dans l'application.

Pour une nouvelle version, installez le nouveau fichier par-dessus.

L'appairage se fait une seule fois par PC. Un téléphone peut garder plusieurs PC : **+ PC** en ajoute un, le crayon le renomme. Pour piloter les bots hors de chez vous, cochez aussi **Aussi en dehors de chez moi (par Internet)** sur le PC.

## Faire tourner les bots sur le téléphone d'un ami

Avec **Relais Bots**, les bots tournent sur le téléphone Android d'un ami, avec sa connexion Wi-Fi. Vous les pilotez depuis votre téléphone, sans PC allumé.

**Chez votre ami** (Android 8 ou plus récent, 64 bits)

1. Installez [BotsManagerHote.apk](https://github.com/rtxm2/bots-manager-versions/releases/latest/download/BotsManagerHote.apk) et ouvrez-le.
2. Appuyez sur les deux boutons d'autorisation : rester allumé écran éteint, et se mettre à jour tout seul.
3. Appuyez sur **Envoyer le code à mon ami**. Le code est valable 24 heures.

Il laisse ensuite le téléphone branché et sur le Wi-Fi. L'application repart seule après un redémarrage, et **Arrêter l'hébergement** l'arrête quand il le veut.

**Chez vous**

1. Dans l'application de votre téléphone, appuyez sur **+ PC** et saisissez le code.
2. Dans l'onglet des bots, ouvrez **Comptes et serveur de ce téléphone**.
3. Choisissez le serveur et ajoutez les comptes, à la main ou depuis la sauvegarde de votre PC. Seuls les comptes cochés partent sur ce téléphone.

À savoir :

- Sans Wi-Fi, les bots sont déconnectés : l'application n'utilise pas les données mobiles pour jouer.
- Les comptes Microsoft ne fonctionnent pas sur un téléphone hôte.
- Les mots de passe des comptes envoyés sont enregistrés, chiffrés, sur le téléphone de votre ami. N'envoyez que les comptes utiles, à quelqu'un de confiance.

## Mises à jour

Sur le PC, elles sont automatiques. À chaque ouverture, le launcher cherche la dernière version, la télécharge si besoin et vérifie le fichier reçu avant de l'installer. Sans Internet, la version déjà installée s'ouvre.

Si l'application est déjà ouverte, fermez-la, puis relancez-la par le raccourci pour recevoir la mise à jour.

**Relais Bots** se met aussi à jour seul, si l'autorisation a été donnée. Sur Android 8 à 11, il faut appuyer sur une notification à chaque nouvelle version.

## Ce que fait l'application

- **Bots** : ajout, groupes, connexion et déconnexion étalées dans le temps, reconnexion automatique, connexion à l'ouverture en option.
- **Comptes Microsoft** : connexion par un code à saisir sur le site de Microsoft, pour les serveurs qui exigent un compte officiel.
- **Profils de serveur** : `/register`, `/login` et commandes de départ propres à chaque serveur. Changer de profil ne déconnecte pas les bots déjà en jeu.
- **Déplacements** : au clavier, vers un bot ou vers des coordonnées, avec réglage du regard.
- **Séquences** : un éditeur à blocs pour automatiser des actions, avec conditions, boucles et variables. Une séquence peut se lancer à chaque connexion d'un bot.
- **Suivi** : chat, inventaires, clés, argent, points, temps de potion restant, et joueurs en ligne rangés par serveur.
- **Potions** : les achats de potions en un bouton, avec confirmation.

Utilisez-la uniquement sur des serveurs où vous avez le droit de faire jouer des bots.

## Vos données

Vos bots, mots de passe et réglages restent sur votre PC, dans un fichier chiffré par Windows. Le launcher ne les envoie nulle part, et ils ne passent pas d'un PC à l'autre. Seule exception : les comptes que vous envoyez vous-même sur un téléphone hôte.

Hors de chez vous, et toujours avec un iPhone ou un téléphone hôte, les échanges passent par un relais public gratuit. Ils sont chiffrés : le relais ne peut pas les lire.

Pour les emporter sur un autre PC, ouvrez la page des bots, partie **Sauvegarde : bots et séquences**, puis **Exporter tout**. Ce fichier contient les mots de passe **en clair** : ne le partagez pas. Les connexions aux comptes Microsoft n'y sont pas : il faut les refaire sur l'autre PC.

## Désinstaller

Dans les Paramètres de Windows, rubrique **Applications**, choisissez **Bots Manager (launcher)**. Vos bots et réglages sont conservés.

## En cas de problème

| Message ou situation | Que faire |
|---|---|
| « Bots Manager est déjà ouvert » | Fermez l'application, puis cliquez sur **Réessayer**. |
| « Impossible de télécharger Bots Manager » | Vérifiez votre connexion Internet, puis cliquez sur **Réessayer**. |
| Le téléphone ne trouve pas le PC | Vérifiez que le PC est allumé avec Bots Manager ouvert. Hors de chez vous, **Aussi en dehors de chez moi** doit être coché. |
| « Le téléphone qui héberge n'est pas sur le Wi-Fi » | Demandez à votre ami de reconnecter son téléphone au Wi-Fi. |
| « Il manque WebView2 » | Installez le composant Microsoft dont le téléchargement s'ouvre, puis cliquez sur **Réessayer**. |

## Les autres fichiers

Dans les [versions publiées](https://github.com/rtxm2/bots-manager-versions/releases), trois fichiers sont à télécharger selon l'appareil :

| Fichier | Pour |
|---|---|
| `Installeur.Bots.Manager.exe` | votre PC |
| `Bots.Manager.apk` | votre téléphone Android, pour piloter les bots |
| `BotsManagerHote.apk` (Relais Bots) | le téléphone Android d'un ami, pour y faire tourner les bots |

Les autres fichiers servent au launcher. Ce dépôt ne contient pas le code source.
