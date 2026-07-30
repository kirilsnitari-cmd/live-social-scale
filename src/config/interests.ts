/** Interest catalog for onboarding and profile matching. */
export const interests: { id: string; label: string }[] = [
  { id: "tennis", label: "Теннис" },
  { id: "running", label: "Бег" },
  { id: "gym", label: "Спортзал" },
  { id: "coffee", label: "Кофе" },
  { id: "food", label: "Еда" },
  { id: "nightlife", label: "Вечеринки" },
  { id: "music", label: "Музыка" },
  { id: "art", label: "Искусство" },
  { id: "startups", label: "Стартапы" },
  { id: "networking", label: "Нетворкинг" },
  { id: "surf", label: "Сёрф и море" },
  { id: "yoga", label: "Йога" },
  { id: "travel", label: "Путешествия" },
  { id: "cinema", label: "Кино" },
  { id: "books", label: "Книги" },
  { id: "pets", label: "Питомцы" },
];

const byId = new Map(interests.map((i) => [i.id, i.label] as const));

export function interestLabel(id: string): string {
  return byId.get(id) ?? id;
}
