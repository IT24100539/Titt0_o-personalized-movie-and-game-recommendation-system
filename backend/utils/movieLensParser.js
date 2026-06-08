const fs = require('fs');
const readline = require('readline');

const GENRE_NAMES = [
  'Unknown', 'Action', 'Adventure', 'Animation', "Children's", 'Comedy',
  'Crime', 'Documentary', 'Drama', 'Fantasy', 'Film-Noir', 'Horror',
  'Musical', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western',
];

function parseMovieTitle(rawTitle) {
  const match = rawTitle.trim().match(/^(.+?)\s*\((\d{4})\)$/);
  if (match) {
    return { title: rawTitle.trim(), searchTitle: match[1].trim(), year: Number(match[2]) };
  }
  return { title: rawTitle.trim(), searchTitle: rawTitle.trim(), year: null };
}

function parseUItemLine(line) {
  const parts = line.split('|');
  if (parts.length < 5) return null;

  const movieId = parts[0].trim();
  const rawTitle = parts[1].trim();
  const { title, searchTitle, year } = parseMovieTitle(rawTitle);

  const genreFlags = parts.slice(5, 5 + GENRE_NAMES.length).map((v) => Number(v));
  const genres = GENRE_NAMES.filter((_, i) => genreFlags[i] === 1);
  const primaryGenre = genres[0] || 'Drama';

  return {
    movieId,
    title,
    searchTitle,
    year,
    genre: primaryGenre,
    genres: genres.length ? genres : ['Drama'],
    platform: 'netflix',
    image: '',
    communityRating: 0,
  };
}

async function loadMoviesFromDataset(dataPath) {
  const movies = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(dataPath),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    const movie = parseUItemLine(line);
    if (movie) movies.push(movie);
  }

  return movies;
}

module.exports = { loadMoviesFromDataset, parseMovieTitle, GENRE_NAMES };
