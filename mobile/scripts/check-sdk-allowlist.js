#!/usr/bin/env node
// Fails CI if a new npm dependency or a known ad/analytics/crash Android
// gradle group gets added without going through the child-safe SDK review
// described in sdk-allowlist.json. See CHILD_SAFE_SDK_COMPLIANCE_PLAN.md §2.6.

const fs = require("fs");
const path = require("path");

const mobileDir = path.resolve(__dirname, "..");
const allowlist = JSON.parse(
  fs.readFileSync(path.join(mobileDir, "sdk-allowlist.json"), "utf8")
);
const pkg = JSON.parse(
  fs.readFileSync(path.join(mobileDir, "package.json"), "utf8")
);

let failed = false;

const allowedDeps = new Set(allowlist.allowedDependencies);
const actualDeps = Object.keys(pkg.dependencies || {});
const unlisted = actualDeps.filter((dep) => !allowedDeps.has(dep));
if (unlisted.length > 0) {
  failed = true;
  console.error(
    "SDK allowlist check FAILED: the following runtime dependencies are not in mobile/sdk-allowlist.json:\n" +
      unlisted.map((d) => `  - ${d}`).join("\n") +
      "\n\nBefore adding a new dependency, check it against the Google Play SDK " +
      "Index (https://play.google.com/sdk-index) and, for analytics/crash/ads " +
      "SDKs, Apple's third-party analytics restrictions, then add it to " +
      "sdk-allowlist.json with the review outcome noted in " +
      "CHILD_SAFE_SDK_COMPLIANCE_PLAN.md."
  );
}

const gradlePath = path.join(mobileDir, "android", "app", "build.gradle");
if (fs.existsSync(gradlePath)) {
  const gradle = fs.readFileSync(gradlePath, "utf8");
  const deniedGroups = allowlist.deniedAndroidGradleGroups || [];
  const hits = deniedGroups.filter((group) => gradle.includes(group));
  if (hits.length > 0) {
    failed = true;
    console.error(
      "SDK allowlist check FAILED: android/app/build.gradle references a " +
        "denylisted ad/analytics/crash dependency group:\n" +
        hits.map((h) => `  - ${h}`).join("\n")
    );
  }
}

const manifestPath = path.join(
  mobileDir,
  "android",
  "app",
  "src",
  "main",
  "AndroidManifest.xml"
);
if (fs.existsSync(manifestPath)) {
  const manifest = fs.readFileSync(manifestPath, "utf8");
  if (manifest.includes("com.google.android.gms.permission.AD_ID")) {
    failed = true;
    console.error(
      "SDK allowlist check FAILED: AndroidManifest.xml requests the " +
        "AD_ID permission. This app declares no ads/tracking — adding this " +
        "permission contradicts that declaration and the Play Families " +
        "Policy posture documented in CHILD_SAFE_SDK_COMPLIANCE_PLAN.md."
    );
  }
}

if (failed) {
  process.exit(1);
}
console.log("SDK allowlist check passed.");
