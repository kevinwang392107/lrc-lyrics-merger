import { describe, expect, it } from "vitest";
import { installStepsFor } from "./install";

describe("installStepsFor", () => {
  it("explains Safari's Share menu on an iPhone", () => {
    const iPhone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
    expect(installStepsFor(iPhone, 5)).toBe("installStepsIos");
  });

  it("knows an iPad that asks for the desktop site by its touch screen", () => {
    const iPad =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
    expect(installStepsFor(iPad, 5)).toBe("installStepsIos");
  });

  it("explains browser menus on a Mac and elsewhere", () => {
    const mac =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
    const firefox =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
    expect(installStepsFor(mac, 0)).toBe("installStepsOther");
    expect(installStepsFor(firefox, 0)).toBe("installStepsOther");
  });
});
