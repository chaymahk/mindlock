# MindLock - Application de Gestion du Temps d'Écran

## Description

MindLock est une application web de gestion du temps d'écran destinée à aider les utilisateurs à réduire leur dépendance aux réseaux sociaux et à améliorer leur productivité et leur concentration.

Le site web permet aux utilisateurs de :
- Suivre le temps passé sur différentes plateformes et applications
- Définir des limites quotidiennes d'utilisation
- Bloquer automatiquement l'accès aux applications ou sites distrayants lorsque ces limites sont dépassées
- Définir des objectifs personnalisés
- Participer à des défis quotidiens
- Consulter des statistiques détaillées

## Technologies Utilisées

- HTML5
- CSS3
- JavaScript / jQuery
- Intégration multimédia

## Structure du Projet

- `index.html` - Page principale avec toutes les vues (SPA)
- `welcome.html` - Page d'accueil
- `onboarding.html` - Page de démarrage/configuration
- `today.html` - Vue "Aujourd'hui"
- `summary.html` - Vue "Résumé" avec statistiques
- `challenges.html` - Page des défis et récompenses
- `goals.html` - Page des objectifs personnalisés
- `friends.html` - Page des amis
- `app.js` - Logique principale de l'application
- `styles.css` - Styles CSS

## Comment Lancer le Projet

### Option 1 : Serveur Local (Recommandé)

**Windows :**
1. Double-cliquez sur `start-server.bat`
2. Ouvrez votre navigateur et allez à `http://localhost:8000`

**Manuel avec Python :**
```bash
python -m http.server 8000
```

**Manuel avec Node.js :**
```bash
npx http-server -p 8000
```

### Option 2 : Ouvrir Directement

Vous pouvez ouvrir `index.html` directement dans votre navigateur, mais certaines fonctionnalités (comme le chargement dynamique de contenu) peuvent ne pas fonctionner à cause des restrictions CORS.

## Fonctionnalités

### Navigation
- Menu hamburger (☰) en haut à gauche pour accéder à toutes les pages
- Barre de navigation en bas pour les pages principales
- Navigation fluide entre les différentes vues

### Fonctionnalités Principales
- **Suivi du temps d'écran** : Affichage du temps passé sur différentes applications
- **Objectifs quotidiens** : Définition et suivi d'objectifs personnalisés
- **Défis** : Défis quotidiens et hebdomadaires avec système de points
- **Statistiques** : Graphiques et analyses détaillées
- **Système de points** : Gagnez des points en atteignant vos objectifs
- **Badges** : Débloquez des badges en progressant

## Notes Techniques

- L'application utilise le localStorage pour sauvegarder les données utilisateur
- Le système de blocage est simulé (démo web)
- Compatible avec les navigateurs modernes (Chrome, Firefox, Edge, Safari)
