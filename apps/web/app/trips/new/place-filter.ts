function fold(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

export function placeFilter(query: string) {
  const terms = fold(query).split(/\s+/u).filter(Boolean);
  return (place: { name: string; district: string; id: string }) => {
    const text = fold(`${place.name} ${place.district}`);
    return terms.every((term) => {
      if (/^p\d+$/u.test(term)) return place.id.startsWith(term);
      if (/^\d+$/u.test(term)) return text.match(/\d+/gu)?.includes(term) ?? false;
      return text.includes(term);
    });
  };
}
