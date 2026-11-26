import { describe, it, expect } from "vitest";
import { authorDisplay, hostOf, isOfficialHost, screenContent } from "../src/services/moderation.js";

const unis = new Set(["tum.de", "polimi.it"]);
const decision = (t: string) => screenContent(t, unis).decision;

describe("Module 11: scam screening blocks clear scams", () => {
  it.each([
    "We offer 100% guaranteed admission to German universities",
    "Visa guaranteed in 2 weeks",
    "Pay the fee now to secure your scholarship seat",
    "Upfront payment required for processing",
    "Send the amount via Western Union",
    "We can arrange fake bank statements",
    "Selling IELTS certificates, band 8",
    "No problem - 100% guaranteed visa",
    "Your admission is guaranteed with us",
    "Admission not a problem, guaranteed",
  ])("blocks: %s", (text) => {
    expect(decision(text)).toBe("block");
  });

  it("explains why a post was blocked", () => {
    const r = screenContent("Guaranteed admission for everyone");
    expect(r.flags).toContain("guaranteed_outcome");
    expect(r.message).toMatch(/Nobody can guarantee/);
  });
});

describe("Module 11: warnings about scams are allowed", () => {
  it.each([
    "No agent can guarantee admission, so be careful",
    "Beware of anyone offering guaranteed visa approval",
    "Nobody can guarantee a scholarship",
    "My admission was not guaranteed, I had to work hard",
  ])("allows: %s", (text) => {
    expect(decision(text)).toBe("approve");
  });
});

describe("Module 11: holds content for review", () => {
  it("holds unofficial links but not official ones", () => {
    expect(screenContent("See https://cheap-visas.xyz/apply", unis).flags).toContain("unofficial_link");
    expect(screenContent("Check www.agentsite.com for details", unis).decision).toBe("review");
    expect(decision("Official info: https://www.daad.de/en/")).toBe("approve");
    expect(decision("Apply at https://www.tum.de/en/studies")).toBe("approve");
    expect(decision("See https://www.mit.edu/admissions")).toBe("approve");
    expect(decision("Embassy page: https://pakistan.diplo.de")).toBe("approve");
  });

  it("doesn't trust look-alike domains", () => {
    expect(decision("Apply at https://tum.de.evil.com")).toBe("review");
    expect(decision("Apply at https://faketum.de")).toBe("review");
  });

  it("holds emails, phone numbers and off-platform contact", () => {
    expect(screenContent("Email me at agent@example.com").flags).toContain("contact_details");
    expect(screenContent("Call +92 300 1234567 for help").flags).toContain("contact_details");
    expect(screenContent("Message me on WhatsApp").flags).toContain("off_platform_contact");
  });

  it("doesn't mistake years or scores for phone numbers", () => {
    expect(decision("I applied in 2025 and got IELTS 7.5 with CGPA 3.65")).toBe("approve");
    expect(decision("Deadline 15.01.2027 for the winter semester")).toBe("approve");
  });

  it("holds promotion and pressure tactics", () => {
    expect(screenContent("Our consultancy services are available for you").flags).toContain("promotion");
    expect(screenContent("Limited seats, act now!").flags).toContain("urgency_pressure");
  });

  it("publishes ordinary questions straight away", () => {
    expect(decision("Has anyone received the APS certificate recently? How long did it take?")).toBe("approve");
  });
});

describe("Module 11: helpers", () => {
  it("reads hosts safely", () => {
    expect(hostOf("https://www.TUM.de/en")).toBe("tum.de");
    expect(hostOf("daad.de/path")).toBe("daad.de");
    expect(hostOf("http://")).toBe("");
  });

  it("matches official suffixes and subdomains", () => {
    expect(isOfficialHost("admissions.stanford.edu", new Set())).toBe(true);
    expect(isOfficialHost("campus.tum.de", unis)).toBe(true);
    expect(isOfficialHost("", unis)).toBe(false);
  });

  it("shows only first name and last initial", () => {
    const team = "team@beyondborders.local";
    expect(authorDisplay({ full_name: "Ali Raza Khan", email: "a@x.com" }, team)).toBe("Ali K.");
    expect(authorDisplay({ full_name: "Sara", email: "s@x.com" }, team)).toBe("Sara");
    expect(authorDisplay({ full_name: "Beyond Borders Team", email: team }, team)).toBe("Beyond Borders Team");
    expect(authorDisplay(null, team)).toBe("Former member");
  });
});
