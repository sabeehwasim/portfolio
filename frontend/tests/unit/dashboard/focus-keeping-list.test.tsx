import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FocusKeepingList } from "@/features/dashboard/components/FocusKeepingList";

/** A panel like Today's "To pack": each row has a link, then its button. */
function Packing({ ids }: { ids: number[] }) {
  return (
    <>
      <button type="button">Elsewhere</button>
      <section>
        <h2>To pack</h2>
        {ids.length === 0 ? (
          <p>Nothing is waiting to be packed.</p>
        ) : (
          <FocusKeepingList>
            {ids.map((id) => (
              <li key={id}>
                <a href={`#${id}`}>{`Order ${id}`}</a>
                <button type="button">{`Pack ${id}`}</button>
              </li>
            ))}
          </FocusKeepingList>
        )}
      </section>
    </>
  );
}

describe("a list whose rows leave after an action", () => {
  it("moves focus to the same control in the row that takes the removed row's place", async () => {
    const { rerender } = render(<Packing ids={[1, 2, 3]} />);
    screen.getByRole("button", { name: "Pack 2" }).focus();
    rerender(<Packing ids={[1, 3]} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Pack 3" })).toHaveFocus());
  });

  it("moves focus to the new last row when the last row leaves", async () => {
    const { rerender } = render(<Packing ids={[1, 2]} />);
    screen.getByRole("button", { name: "Pack 2" }).focus();
    rerender(<Packing ids={[1]} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Pack 1" })).toHaveFocus());
  });

  it("moves focus to the panel's heading when the list empties", async () => {
    const { rerender } = render(<Packing ids={[1]} />);
    screen.getByRole("button", { name: "Pack 1" }).focus();
    rerender(<Packing ids={[]} />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "To pack" })).toHaveFocus());
  });

  it("leaves focus alone when it is outside the list", async () => {
    const { rerender } = render(<Packing ids={[1, 2, 3]} />);
    screen.getByRole("button", { name: "Pack 2" }).focus();
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    rerender(<Packing ids={[1, 3]} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("button", { name: "Elsewhere" })).toHaveFocus();
  });

  it("keeps focus in a table's body the same way", async () => {
    const Table = ({ ids }: { ids: number[] }) => (
      <table>
        <FocusKeepingList as="tbody">
          {ids.map((id) => (
            <tr key={id}>
              <td>
                <a href={`#${id}`}>{`Order ${id}`}</a>
              </td>
              <td>
                <button type="button">{`Status of ${id}`}</button>
              </td>
            </tr>
          ))}
        </FocusKeepingList>
      </table>
    );
    const { rerender } = render(<Table ids={[1, 2, 3]} />);
    expect(screen.getByRole("button", { name: "Status of 2" }).closest("tbody")?.parentElement?.tagName).toBe("TABLE");
    screen.getByRole("button", { name: "Status of 2" }).focus();
    rerender(<Table ids={[1, 3]} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Status of 3" })).toHaveFocus());
  });
});

