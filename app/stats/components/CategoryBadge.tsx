import { categoryColor, categoryLabel } from "../lib/collections";

export default function CategoryBadge({ category }: { category: string }) {
  return <span className="stats-category" style={{ color: categoryColor(category) }}>{categoryLabel(category)}</span>;
}
