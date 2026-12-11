import Form from "next/form";
import Link from "next/link";
import {
  hasInventoryFilters,
  type InventoryParams,
  type InventorySort,
  inventoryHref,
  inventorySearch,
  withoutInventoryFilters,
} from "../params";

const SORT_LABELS: Record<InventorySort, string> = {
  cover: "Days of stock left",
  stock: "Lowest stock first",
  name: "Name",
};

const field = "rounded-lg border border-dw-line bg-dw-surface text-dw-ink hover:border-dw-ink";
const select = `${field} py-1.5 pr-8 pl-2.5 text-[13px] font-semibold`;
const labelled = "flex flex-col gap-1.5 text-xs font-semibold text-dw-muted";

/**
 * Search, category, running low and sort, sent as a GET so they land in the URL. Keyed by the URL, so "Clear
 * filters" shows here at once. A category the copy doesn't have, as from another copy's link, stays in the menu
 * so the menu always says what the list is showing.
 */
export function InventoryFilters({ params, categories }: { params: InventoryParams; categories: string[] }) {
  const options =
    params.category !== null && !categories.includes(params.category) ? [...categories, params.category] : categories;
  return (
    <Form
      key={inventorySearch(params)}
      action="/dashboard/demo/inventory"
      className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-[14px] border border-dw-line bg-dw-surface px-5 py-4"
    >
      <label className={`${labelled} w-full sm:w-auto`}>
        Search products
        <input
          type="search"
          name="q"
          defaultValue={params.q}
          placeholder="Name or SKU"
          maxLength={100}
          enterKeyHint="search"
          className={`${field} w-full px-3 py-1.5 text-base font-normal placeholder:text-dw-muted sm:w-56 md:text-[13px]`}
        />
      </label>
      <label className={labelled}>
        Category
        <select name="category" defaultValue={params.category ?? ""} className={select}>
          <option value="">All categories</option>
          {options.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <label className="flex cursor-pointer items-center gap-2 rounded-full border border-dw-line py-1 pr-3 pl-2 text-[13px] font-semibold has-checked:border-dw-ink has-checked:bg-dw-page">
        <input
          type="checkbox"
          name="low"
          value="1"
          defaultChecked={params.lowOnly}
          className="size-4 cursor-pointer accent-dw-ink"
        />
        Running low only
      </label>
      <label className={labelled}>
        Sort
        <select name="sort" defaultValue={params.sort} className={select}>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-4">
        <button
          type="submit"
          className="rounded-lg bg-dw-ink px-4 py-[7px] text-[13px] font-semibold text-white hover:bg-dw-ink/85"
        >
          Apply
        </button>
        {hasInventoryFilters(params) && (
          <Link
            href={inventoryHref(withoutInventoryFilters(params))}
            className="text-[13px] font-bold text-dw-link underline underline-offset-4"
          >
            Clear filters
          </Link>
        )}
      </div>
    </Form>
  );
}
