// Party Mode – genrer för Bergsprängaren (radiokanaler via radio-browser-taggar) och Rock-TV (artister att söka videor på).
// Bara 'rock' (rock + hårdrock/metal) – övriga genrer togs bort dec 2026. Rock-artisterna kommer från js/party-quiz-questions.js (ROCK_ARTISTS).
window.PARTY_GENRES = [
  { id: 'rock', emo: '🤘', name: 'Rock & metal',
    tags: ['hard rock', 'heavy metal', 'classic rock', 'metal', '80s rock'], artists: null },
];
window.partyGenre = id => window.PARTY_GENRES.find(g => g.id === id) || window.PARTY_GENRES[0];
