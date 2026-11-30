function initializeRatings() {
  document.querySelectorAll('.skate-rating').forEach(rating => {
    rating.querySelectorAll('.skate-rating-row').forEach(row => {
      const score = Number(row.dataset.score);
      if (!Number.isInteger(score) || score < 1 || score > 5) return;
      const label = row.querySelector('dt').textContent.trim();
      const stars = document.createElement('span');
      stars.className = 'skate-rating-stars';
      stars.setAttribute('role', 'img');
      stars.setAttribute('aria-label', `5点満点中${score}点`);
      const filled = document.createElement('span');
      filled.setAttribute('aria-hidden', 'true');
      filled.textContent = '★'.repeat(score);
      stars.append(filled);
      if (score < 5) {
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
      note.querySelector('dt').textContent = `${label} · ${score}点`;
      note.querySelectorAll('[data-rating-score]').forEach(value => {
        value.textContent = `★${score}つ`;
      });
    });
  });
}
