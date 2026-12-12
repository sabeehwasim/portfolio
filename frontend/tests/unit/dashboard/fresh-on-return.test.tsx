import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity, useState } from "react";
import { describe, expect, it } from "vitest";
import { FreshOnReturn } from "@/features/dashboard/components/FreshOnReturn";

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {`Clicked ${count}`}
    </button>
  );
}

/** A page as the router keeps it: hidden in an Activity when left, shown again on return. */
function Page({ shown }: { shown: boolean }) {
  return (
    <Activity mode={shown ? "visible" : "hidden"}>
      <FreshOnReturn>
        <Counter />
      </FreshOnReturn>
    </Activity>
  );
}

describe("a page shown again", () => {
  it("starts its contents fresh, though the router kept the page", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Page shown />);
    await user.click(screen.getByRole("button"));
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("Clicked 2");

    rerender(<Page shown={false} />);
    rerender(<Page shown />);

    expect(await screen.findByRole("button", { name: "Clicked 0" })).toBeInTheDocument();
  });

  it("keeps its contents while the page stays shown", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Page shown />);
    await user.click(screen.getByRole("button"));
    rerender(<Page shown />);
    expect(screen.getByRole("button")).toHaveTextContent("Clicked 1");
  });
});
