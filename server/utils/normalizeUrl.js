export const canonicalUrl = (value) => {
  let url;

  try {
    url = new URL(value);
  } catch {
    throw new TypeError('URL must be an absolute, valid URL');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new TypeError('URL protocol must be HTTP or HTTPS');
  }

  url.hash = '';

  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith('utm_')) {
      url.searchParams.delete(key);
    }
  }

  const pathname = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${pathname}${url.search}`;
};

// https://News.Example/story/?utm_source=feed#top -> https://news.example/story
// https://example.com/ -> https://example.com
// https://example.com/story?id=1&utm_campaign=x#part -> https://example.com/story?id=1
