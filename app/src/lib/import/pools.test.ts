import { describe, expect, it } from "vitest";

import { parsePools, splitFields } from "./pools";

const line = (...fields: string[]) => fields.join("\t");

describe("splitFields", () => {
  it("prefers tabs, which is what a spreadsheet paste produces", () => {
    expect(splitFields("Ana\tLopez\ta@b.com\t9 Elm St, Provo UT")).toEqual([
      "Ana",
      "Lopez",
      "a@b.com",
      "9 Elm St, Provo UT",
    ]);
  });

  it("keeps a comma inside a quoted field", () => {
    // The case that makes naive comma splitting wrong: an address.
    expect(splitFields('Ana,Lopez,a@b.com,"900 N 700 W, Provo UT"')).toEqual([
      "Ana",
      "Lopez",
      "a@b.com",
      "900 N 700 W, Provo UT",
    ]);
  });

  it("unescapes a doubled quote", () => {
    expect(splitFields('a,"the ""blue"" house"')).toEqual(["a", 'the "blue" house']);
  });
});

describe("parsePools", () => {
  it("reads a full row", () => {
    const { rows, errors } = parsePools(
      line("Ana", "Lopez", "A@B.com", "9 Elm St", "Tuesday", "45"),
    );
    expect(errors).toEqual([]);
    expect(rows[0]).toEqual({
      first_name: "Ana",
      last_name: "Lopez",
      email: "a@b.com",
      address: "9 Elm St",
      service_weekday: 2,
      est_duration_minutes: 45,
    });
  });

  it("defaults the optional columns", () => {
    const { rows } = parsePools(line("Ana", "", "a@b.com", "9 Elm St"));
    expect(rows[0].last_name).toBeNull();
    expect(rows[0].service_weekday).toBeNull();
    expect(rows[0].est_duration_minutes).toBe(30);
  });

  it("accepts a weekday as a name, an abbreviation or a number", () => {
    for (const [given, expected] of [
      ["Sunday", 0],
      ["sun", 0],
      ["Wednesday", 3],
      ["wed", 3],
      ["6", 6],
    ] as const) {
      const { rows, errors } = parsePools(line("A", "", "a@b.com", "1 St", given));
      expect(errors, `weekday ${given}`).toEqual([]);
      expect(rows[0].service_weekday, `weekday ${given}`).toBe(expected);
    }
  });

  it("reports a missing email instead of importing the pool", () => {
    // customers.email is NOT NULL, and a pool whose report goes nowhere is
    // worse than one that failed to import.
    const { rows, errors } = parsePools(line("Ana", "Lopez", "", "9 Elm St"));
    expect(rows).toEqual([]);
    expect(errors[0]).toMatchObject({ line: 1, reason: "No email" });
  });

  it("reports a malformed email", () => {
    const { errors } = parsePools(line("Ana", "", "not-an-email", "9 Elm St"));
    expect(errors[0].reason).toContain("Not an email");
  });

  it("reports a missing address and a missing name", () => {
    expect(parsePools(line("Ana", "", "a@b.com", "")).errors[0].reason).toBe("No address");
    expect(parsePools(line("", "", "a@b.com", "9 Elm St")).errors[0].reason).toBe("No first name");
  });

  it("reports an unrecognised weekday rather than guessing", () => {
    const { rows, errors } = parsePools(line("Ana", "", "a@b.com", "9 Elm St", "Someday"));
    expect(rows).toEqual([]);
    expect(errors[0].reason).toContain("Not a weekday");
  });

  it("rejects nonsense minutes", () => {
    expect(parsePools(line("A", "", "a@b.com", "1 St", "", "0")).errors[0].reason).toContain(
      "minutes",
    );
    expect(parsePools(line("A", "", "a@b.com", "1 St", "", "half")).errors[0].reason).toContain(
      "minutes",
    );
  });

  it("skips blank lines without reporting them", () => {
    const input = [
      line("A", "", "a@b.com", "1 St"),
      "",
      "   ",
      line("B", "", "b@c.com", "2 St"),
    ].join("\n");
    const { rows, errors } = parsePools(input);
    expect(rows).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  it("skips a header row the person pasted by accident", () => {
    const input = [
      line("First name", "Last name", "Email", "Address"),
      line("Ana", "Lopez", "a@b.com", "9 Elm St"),
    ].join("\n");
    const { rows, errors } = parsePools(input);
    expect(rows).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it("numbers errors by the line as pasted, so they can be found", () => {
    const input = [
      line("A", "", "a@b.com", "1 St"),
      line("B", "", "", "2 St"),
      line("C", "", "c@d.com", "3 St"),
    ].join("\n");
    const { rows, errors } = parsePools(input);
    expect(rows).toHaveLength(2);
    expect(errors).toHaveLength(1);
    expect(errors[0].line).toBe(2);
  });

  it("imports the good rows even when some are bad", () => {
    // Rejecting the whole paste because one row is wrong would mean retyping
    // a list that is mostly fine.
    const input = [line("A", "", "a@b.com", "1 St"), line("B", "", "nope", "2 St")].join("\n");
    expect(parsePools(input).rows).toHaveLength(1);
  });
});
