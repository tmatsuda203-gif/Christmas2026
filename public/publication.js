function initializePublicationNotes() {
  const updated = document.querySelector('[data-site-updated]');
  const date = updated?.getAttribute('datetime');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
  const [year, month, day] = date.split('-').map(Number);
  updated.textContent = `${month}/${day} 更新`;
  document.querySelectorAll('[data-publication]').forEach(footer => {
    const sources = footer.querySelector('.credits-sources');
    if (!sources) return;
    const open = footer.querySelector('.credits')?.open || false;
    const details = document.createElement('details');
    details.className = 'credits';
    details.open = open;
    const summary = document.createElement('summary');
    summary.textContent = '写真・掲載情報について';
    const timestamp = document.createElement('p');
    timestamp.className = 'publication-date';
    const time = document.createElement('time');
    time.setAttribute('datetime', date);
    time.textContent = `最終更新：${year}年${month}月${day}日`;
    timestamp.append(time);
    const information = document.createElement('p');
    information.textContent = '開催日・営業時間・メニューは変更される場合があります。利用前に各公式案内をご確認ください。食べログの点数は掲載時点のものです。';
    const photos = document.createElement('p');
    photos.textContent = '写真には過去の開催・他店舗の掲載例・イメージを含みます。撮影年や利用条件は、写真付近の注記と以下の出典をご確認ください。';
    details.append(summary, timestamp, information, photos, sources);
    footer.replaceChildren(details);
  });
}
