import { describe, expect, it } from "vitest";
import { NODE_KINDS } from "../../../schema/graph.ts";
import { lucideIcon } from "../../../schema/icons.ts";
import { KIND_STYLES } from "../../theme/kinds.ts";
import { ICON_OBJECTS, objectOf, showsIcon } from "./select.ts";

describe("objectOf", () => {
  it("draws each kind with its own icon as that kind", () => {
    for (const kind of NODE_KINDS) expect(objectOf(kind, KIND_STYLES[kind].icon)).toBe(kind);
  });

  it("draws an app's own service and an outside provider as the thing their icon shows", () => {
    for (const kind of ["service", "external"] as const) {
      expect(objectOf(kind, "mail")).toBe("envelope");
      expect(objectOf(kind, "credit-card")).toBe("card");
      expect(objectOf(kind, "app-window")).toBe("window");
      expect(objectOf(kind, "code-xml")).toBe("code");
      expect(objectOf(kind, "hard-drive")).toBe("disk");
      expect(objectOf(kind, "search")).toBe("magnifier");
      expect(objectOf(kind, "lock")).toBe("padlock");
      expect(objectOf(kind, "bell")).toBe("bell");
      expect(objectOf(kind, "cpu")).toBe("chip");
    }
  });

  it("gives icons that mean the same the same object", () => {
    expect(objectOf("service", "mail-open")).toBe("envelope");
    expect(objectOf("service", "panels-top-left")).toBe("window");
    expect(objectOf("service", "code")).toBe("code");
    expect(objectOf("service", "lock-keyhole")).toBe("padlock");
    expect(objectOf("service", "shield-check")).toBe("padlock");
    expect(objectOf("service", "brain-circuit")).toBe("chip");
  });

  it("keeps the kind's shape for an icon without an object", () => {
    expect(objectOf("service", "rocket")).toBe("service");
    expect(objectOf("external", "rocket")).toBe("external");
    expect(objectOf("service", "constructor")).toBe("service");
  });

  it("keeps the shape of a kind that has a meaning of its own, whatever its icon", () => {
    for (const kind of ["actor", "database", "queue", "document", "decision"] as const)
      expect(objectOf(kind, "mail")).toBe(kind);
  });

  it("only maps icons a graph can name", () => {
    for (const icon of ICON_OBJECTS.keys()) expect(lucideIcon(icon), icon).toBeDefined();
  });
});

describe("showsIcon", () => {
  it("is so for a service, which carries any icon, and for an icon with an object", () => {
    expect(showsIcon("service", "rocket")).toBe(true);
    expect(showsIcon("external", "mail")).toBe(true);
  });

  it("is so for a kind's own icon, whose meaning its shape already has", () => {
    for (const kind of NODE_KINDS) expect(showsIcon(kind, KIND_STYLES[kind].icon)).toBe(true);
  });

  it("is not for an icon the graph chose and the shape cannot show", () => {
    expect(showsIcon("database", "package")).toBe(false);
    expect(showsIcon("external", "cloud")).toBe(false);
    expect(showsIcon("actor", "mail")).toBe(false);
  });
});
