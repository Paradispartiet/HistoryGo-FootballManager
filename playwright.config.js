import { defineConfig, devices } from "@playwright/test";

const FULL_SEASON_SPEC = /manager-career-full-season-playthrough-v1\.spec\.js/;
const WEBKIT_TRAINING_SPEC = /manager-training-webkit-mobile\.spec\.js/;

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 30_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  webServer: {
    // Reuse connections for the module graph during repeated mobile navigations.
    command: "python3 -m http.server 4173 --bind 127.0.0.1 --protocol HTTP/1.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 15_000
  },
  projects: [
    {
      name: "chromium",
      testIgnore: [FULL_SEASON_SPEC, WEBKIT_TRAINING_SPEC],
      use: { ...devices["Desktop Chrome"] }
    },
    {
      name: "chromium-full-season",
      testMatch: FULL_SEASON_SPEC,
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"] }
    },
    // Safari-engine training coverage, separate from the existing tactics WebKit lane.
    {
      name: "webkit-training-iphone",
      testMatch: WEBKIT_TRAINING_SPEC,
      use: { ...devices["iPhone 13"] }
    },
    {
      name: "webkit-training-ipad",
      testMatch: WEBKIT_TRAINING_SPEC,
      use: { ...devices["iPad (gen 7)"] }
    },
    ...(process.env.HGFM_GLIMT_WEBKIT === "1" ? [{
      name: "webkit-glimt-ipad",
      testMatch: /glimt-historical-exhibition\.spec\.js$/,
      use: { ...devices["iPad (gen 7)"] }
    }] : []),
    ...(process.env.HGFM_TACTICS_WEBKIT === "1" ? [{
      // Opt-in Safari-engine check; physical iPad Safari sign-off is separate.
      name: "webkit-ipad-tactics",
      testMatch: /(?:manager-tactics-responsive-v1|manager-portal-landing-ipad-v1|press-escape-scenario|manager-matchday-scene-v1)\.spec\.js$/,
      grep: /manager-tactics-responsive-v1|manager-portal-landing-ipad-v1|press-escape-scenario|@brann-pilot/,
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1194, height: 834 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2
      }
    }] : [])
  ]
});
