const axios = require('axios');

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPosterFromTmdb(title, year, apiKey) {
  if (!apiKey) return { image: '', communityRating: 0 };

  const { data } = await axios.get('https://api.themoviedb.org/3/search/movie', {
    params: {
      api_key: apiKey,
      query: title,
      year: year || undefined,
      include_adult: false,
    },
    timeout: 10000,
  });

  const result = data.results?.[0];
  if (!result) return { image: '', communityRating: 0 };

  return {
    image: result.poster_path ? `${TMDB_IMAGE_BASE}${result.poster_path}` : '',
    communityRating: result.vote_average ? Math.round(result.vote_average * 10) / 10 : 0,
  };
}

async function fetchPosterFromOmdb(title, year, apiKey) {
  if (!apiKey) return { image: '', communityRating: 0 };

  const { data } = await axios.get('https://www.omdbapi.com/', {
    params: {
      apikey: apiKey,
      t: title,
      y: year || undefined,
      type: 'movie',
    },
    timeout: 10000,
  });

  if (data.Response === 'False') return { image: '', communityRating: 0 };

  const imdbRating = parseFloat(data.imdbRating);
  return {
    image: data.Poster && data.Poster !== 'N/A' ? data.Poster : '',
    communityRating: Number.isFinite(imdbRating) ? imdbRating : 0,
  };
}

function generateFallbackPoster(title, movieId) {
  const palettes = ['e50914', 'b81d24', '564d4d', '831010', '221f1f', '2d2d2d'];
  const bg = palettes[Number(movieId) % palettes.length];
  const label = (title || 'M').replace(/\s*\(\d{4}\)$/, '').slice(0, 18);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#${bg}"/><stop offset="100%" stop-color="#141414"/>
    </linearGradient></defs>
    <rect fill="url(#g)" width="300" height="450"/>
    <text x="150" y="210" font-size="14" fill="#999" text-anchor="middle" font-family="sans-serif">NETFLIX</text>
    <text x="150" y="250" font-size="22" fill="white" text-anchor="middle" font-family="sans-serif">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

async function fetchMoviePoster(title, year, { tmdbKey, omdbKey, movieId, useFallback = true }) {
  try {
    const tmdb = await fetchPosterFromTmdb(title, year, tmdbKey);
    if (tmdb.image) return tmdb;
  } catch {
    /* try OMDb next */
  }

  try {
    const omdb = await fetchPosterFromOmdb(title, year, omdbKey);
    if (omdb.image) return omdb;
  } catch {
    /* no poster found */
  }

  if (useFallback && movieId) {
    return { image: generateFallbackPoster(title, movieId), communityRating: 0 };
  }

  return { image: '', communityRating: 0 };
}

async function enrichMoviesWithPosters(movies, options = {}) {
  const { tmdbKey, omdbKey, concurrency = 5, delayMs = 120, onProgress } = options;

  if (!tmdbKey && !omdbKey) {
    console.warn('No TMDB_API_KEY or OMDB_API_KEY — using generated Netflix-style posters.');
    return movies.map((movie) => ({
      ...movie,
      image: movie.image || generateFallbackPoster(movie.title, movie.movieId),
    }));
  }

  const enriched = [];
  let found = 0;

  for (let i = 0; i < movies.length; i += concurrency) {
    const batch = movies.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (movie) => {
        const { image, communityRating } = await fetchMoviePoster(
          movie.searchTitle || movie.title,
          movie.year,
          { tmdbKey, omdbKey, movieId: movie.movieId, useFallback: !tmdbKey && !omdbKey }
        );
        if (image) found += 1;
        return {
          ...movie,
          image: image || movie.image,
          communityRating: communityRating || movie.communityRating,
        };
      })
    );

    enriched.push(...results);
    onProgress?.(Math.min(i + concurrency, movies.length), movies.length, found);

    if (i + concurrency < movies.length) {
      await sleep(delayMs);
    }
  }

  return enriched;
}

module.exports = { fetchMoviePoster, enrichMoviesWithPosters, generateFallbackPoster };
