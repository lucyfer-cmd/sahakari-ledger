import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import i18n from "../i18n";
import { LanguageToggle } from "./LanguageToggle";

describe("LanguageToggle", () => {
  it("exposes an accessible button group with lang and aria-pressed attributes", async () => {
    const user = userEvent.setup();
    render(<LanguageToggle />);

    const group = screen.getByRole("group", { name: "Language" });
    expect(group).toBeInTheDocument();

    const english = screen.getByRole("button", { name: "English" });
    const nepali = screen.getByRole("button", { name: "नेपाली" });
    expect(english).toHaveAttribute("lang", "en");
    expect(nepali).toHaveAttribute("lang", "ne");
    expect(english).toHaveAttribute("aria-pressed", "true");

    await user.click(nepali);
    expect(i18n.resolvedLanguage).toBe("ne");
    expect(nepali).toHaveAttribute("aria-pressed", "true");
    expect(english).toHaveAttribute("aria-pressed", "false");
  });
});
