export function initializeRatings(root = document) {
  root.querySelectorAll('.skate-rating').forEach(rating => {
    rating.querySelectorAll('.skate-rating-row').forEach(row => {
      const unrated = row.dataset.score === 'unrated';
      const score = Number(row.dataset.score);
      if (!unrated && (!Number.isInteger(score) || score < 1 || score > 5)) return;
      const label = row.querySelector('dt').textContent.trim();
      const stars = document.createElement('span');
      stars.className = `skate-rating-stars${unrated ? ' skate-rating-unrated' : ''}`;
      stars.setAttribute('role', 'img');
      stars.setAttribute('aria-label', unrated ? '未評価' : `5点満点中${score}点`);
      const filled = document.createElement('span');
      filled.setAttribute('aria-hidden', 'true');
      filled.textContent = unrated ? '—' : '★'.repeat(score);
      stars.append(filled);
      if (!unrated && score < 5) {
        const empty = document.createElement('span');
        empty.className = 'skate-rating-empty';
        empty.setAttribute('aria-hidden', 'true');
        empty.textContent = '☆'.repeat(5 - score);
        stars.append(empty);
      }
      row.querySelector('dd').replaceChildren(stars);
      const note = [...rating.querySelectorAll('[data-rating-note]')]
        .find(item => item.dataset.ratingNote === row.dataset.rating);
      if (!note) return;
      note.querySelector('dt').textContent = `${label} · ${unrated ? '未評価' : `${score}点`}`;
      note.querySelectorAll('[data-rating-score]').forEach(value => {
        value.textContent = unrated ? '—' : `★${score}つ`;
      });
    });
  });

  // Drink meter on dinner cards: five glasses drawn from data-drink-score (1-5).
  root.querySelectorAll('.drink-meter').forEach(meter => {
    const score = Number(meter.dataset.drinkScore);
    const glasses = meter.querySelector('.drink-meter-glasses');
    if (!glasses || !Number.isInteger(score) || score < 1 || score > 5) return;
    glasses.setAttribute('role', 'img');
    glasses.setAttribute('aria-label', `5段階中${score}`);
    glasses.innerHTML = Array.from({ length: 5 }, (_, index) => (
      `<svg${index < score ? ' class="is-filled"' : ''} viewBox="0 0 12 16" aria-hidden="true"><path d="M2 1h8l-.5 4a3.5 3.5 0 0 1-2.75 3.05v5.35H9.2V15H2.8v-1.6h2.45V8.05A3.5 3.5 0 0 1 2.5 5Z"/></svg>`
    )).join('');
  });
}
