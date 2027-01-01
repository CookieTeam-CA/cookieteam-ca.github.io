import Link from "next/link";
import { queryText, type Query } from "../lib/query";
import { Empty, number, date } from "./UI";
import Pagination from "./Pagination";
import Filters from "./Filters";
import { SearchResults } from "./SearchProvider";
import { ItemSlot } from "./MinecraftIcon";
import HeadStack from "./HeadStack";
import PlayerVisual from "./PlayerVisual";
import CategoryBadge from "./CategoryBadge";
import { excludedCategories } from "../lib/query";
import { nameSort, type CollectionRow, type SortOption } from "../lib/collections";
import type { CollectionData } from "../lib/prepared-types";
import CategoryFilters from "./CategoryFilters";
import { formatStatValue } from "../lib/stat-units";

type Column = { key: "category" | "value" | "rank" | "points" | "time" | "completed" | "participants"; label: string; /** Left out of lists on small screens. */ minor?: boolean };
type Props = {
  rows: CollectionRow[]; data: CollectionData; query: Query; columns: Column[]; sortOptions?: SortOption[]; defaultSort?: string;
  defaultView?: "cards" | "list"; prefix?: string; categories?: boolean;
  label?: string; placeholder?: string; empty?: string;
  /** The best value of the whole list. Values then get a bar that compares them with it. */
  maximum?: number;
  /** Always shows the list and leaves out the switch to cards. */
  listOnly?: boolean;
};

const cellClass = (column: Column, numeric: boolean) => [`stats-cell-${column.key}`, numeric && "stats-cell-number", column.minor && "stats-cell-minor"].filter(Boolean).join(" ");

export default function Collection({ rows, data, query, columns, sortOptions = nameSort, defaultSort = "name_asc", defaultView = "cards", prefix = "", categories = false, label = "Einträge", placeholder = "Einträge suchen ...", empty = "Keine passenden Einträge gefunden.", maximum, listOnly = false }: Props) {
  const search = queryText(query, `${prefix}search`);
  const requestedSort = queryText(query, `${prefix}sort`);
  const sort = sortOptions.some(option => option.value === requestedSort) ? requestedSort : defaultSort;
  const requestedView = queryText(query, `${prefix}view`);
  const view = listOnly ? "list" : requestedView === "list" || requestedView === "cards" ? requestedView : defaultView;
  const categoryList = categories ? data.categories : [];
  const excluded = excludedCategories(query, prefix);
  const { page, limit, total, total_pages } = data;
  // Where the rows are players, the place belongs in front of the name.
  const ranked = columns[0]?.key === "rank";
  const listColumns = ranked ? columns.slice(1) : columns;
  // A minor date column moves below the name where the screen is too narrow for it.
  const timeInName = columns.some(column => column.key === "time" && column.minor);
  const podium = (row: CollectionRow) => row.rank && row.rank <= 3 ? `podium-${row.rank}` : "";
  const rank = (row: CollectionRow, prefix = "") => <span className={`stats-rank ${podium(row)}`}>{row.rank ? `${prefix || "#"}${number(row.rank)}` : "–"}</span>;
  const numeric = (column: Column) => ["value", "points", "rank"].includes(column.key);

  function cell(row: CollectionRow, column: Column) {
    if (column.key === "category") return row.category ? <CategoryBadge category={row.category} /> : "–";
    if (column.key === "participants") return <HeadStack players={row.heads ?? []} total={row.participants ?? 0} />;
    if (column.key === "time") return row.time ? date(row.time) : "–";
    if (column.key === "completed") return <span className={row.completed ? "stats-completed" : "stats-muted"}>{row.completed ? "Abgeschlossen" : "Noch offen"}</span>;
    if (column.key === "rank") return rank(row);
    if (column.key === "points") return row.points ? number(row.points) : <span className="stats-muted">0</span>;
    if (row.value === undefined) return "–";
    return row.valueText ?? (row.statKey ? formatStatValue(row.statKey, row.value) : number(row.value));
  }
  function icon(row: CollectionRow) {
    return row.player ? <PlayerVisual uuid={row.player.uuid} username={row.player.username} size={40} /> : row.iconKey ? <ItemSlot statKey={row.iconKey} achievement={row.achievement} /> : null;
  }
  // A card already names its category or place in the head, and a finish date says that it is finished.
  const cardColumns = (row: CollectionRow) => columns.filter(column => !["category", "participants"].includes(column.key)
    && !(ranked && column.key === "rank") && !(column.key === "completed" && row.completed) && !(column.key === "time" && !row.time) && !(column.key === "rank" && !row.rank));

  return <>
    <Filters search={search} sort={sort} sortOptions={sortOptions} defaultSort={defaultSort} view={view} defaultView={listOnly ? "list" : defaultView} switchable={!listOnly} prefix={prefix} label={label} placeholder={placeholder} />
    {categories && categoryList.length > 0 && <CategoryFilters categories={categoryList} excluded={excluded} prefix={prefix} />}
    <p id={`${prefix}liste`} className="stats-note" aria-live="polite">{number(total)} {label}</p>
    <SearchResults table={view === "list"}>
      {!rows.length ? <Empty>{empty}</Empty> : view === "list" ? <div className="stats-table-wrap"><table className={`stats-table${columns.some(column => column.key === "category") ? " stats-table-entries" : ""}`}>
        <thead><tr>{ranked && <th scope="col" className="stats-cell-rank">Platz</th>}<th scope="col">Name</th>{listColumns.map(column => <th scope="col" key={column.key} className={cellClass(column, numeric(column))}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          {ranked && <td className="stats-cell-rank">{rank(row)}</td>}
          <td className="stats-cell-name"><Link prefetch={false} className="stats-record-name" href={row.href}>{icon(row)}<span><span title={row.name}>{row.name}</span>{row.description && <span className="stats-record-description" title={row.description}>{row.description}</span>}{row.category && <CategoryBadge category={row.category} />}{timeInName && <span className="stats-record-time">{row.time ? date(row.time) : "Noch offen"}</span>}</span></Link></td>
          {listColumns.map(column => <td key={column.key} className={cellClass(column, numeric(column))}>{cell(row, column)}{column.key === "value" && maximum && row.value !== undefined ? <span className={`stats-bar ${podium(row)}`} aria-hidden="true"><span style={{ width: `${Math.min(100, row.value / maximum * 100)}%` }} /></span> : null}</td>)}
        </tr>)}</tbody>
      </table></div> : <div className="stats-grid">{rows.map(row => <article className="stats-card" key={row.id}>
        <div className="stats-card-head">{icon(row)}<div><h3><Link prefetch={false} href={row.href}>{row.name}</Link></h3>{row.category ? <CategoryBadge category={row.category} /> : ranked && rank(row, "Platz ")}</div></div>
        {row.description && <p>{row.description}</p>}
        {cardColumns(row).length > 0 && <dl>{cardColumns(row).map(column => <div key={column.key}><dt>{column.label}</dt><dd>{cell(row, column)}</dd></div>)}</dl>}
        {row.heads && <div className="stats-card-players"><HeadStack players={row.heads} total={row.participants ?? 0} /></div>}
      </article>)}</div>}
      <Pagination page={page} total={total} size={limit} pages={total_pages} query={query} prefix={prefix} label={label} target={`${prefix}liste`} />
    </SearchResults>
  </>;
}
