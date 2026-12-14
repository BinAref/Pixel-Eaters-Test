# Pixel Eaters for Flutter

Flutter 3.38.1 and Dart 3.10.0 are the reference toolchain. Android uses Java 17 and the Android SDK. iOS requires Xcode and CocoaPods on macOS.

## Run and verify

Run from this directory. Run Android builds sequentially so Flutter generates the plugin registrant for the current target.

```sh
flutter pub get
flutter run -d chrome
flutter analyze
flutter test
flutter devices
flutter test integration_test/journeys_test.dart -d DEVICE_ID
flutter build apk --release
flutter build web --release --no-web-resources-cdn
```

The review APK uses local debug signing. A store release requires a private signing setup outside Git.

## Architecture

- `lib/engine` contains the board, ordered distance queue and solver. The bite-trace test checks the chosen cell for every bite in all 1,038 solutions.
- `lib/game` owns round time, flight, feeding, helpers, wins, losses and sound playback.
- `lib/data` owns catalog decoding, picture conversion and serialized saves. SQLite writes native profile and custom rounds in one transaction. IndexedDB imports legacy browser data and original image blobs once, on the same origin. Mobile installs have independent progress.
- `lib/ui` contains routes, widgets and painters. `GameScope` exposes one listenable player and a read-only catalog. Only a live play route needs a frame ticker.
- Integration tests supply a sample PNG at the file-selection boundary and exercise the editor and an isolated SQLite database.

## Updating resources

Run the relevant exports from the repository root after updating the web sources. The icon tool uses Pillow. The browser check uses Python Playwright with Chromium or Chrome selected by `CHROMIUM_PATH`.

```sh
node tools/export-flutter.js
node tools/export-flutter-audio.js
python tools/export-flutter-icons.py
dart format flutter_app/lib/ui/words.dart
python tools/check-flutter-web.py --previews
```

The first export generates catalogs, bite traces, bilingual ARB files and typed messages. The last command expects a root-relative release build in `flutter_app/build/web`. To test the Pages path locally, build with `flutter build web --release --no-web-resources-cdn --base-href /Pixel-Eaters-Test/` and run `python tools/check-flutter-web.py --pages` from the repository root. The same script accepts `--url https://binaref.github.io/Pixel-Eaters-Test/` to verify the published build in isolated browser profiles.

## Release and save migration

The Flutter workflow checks pull requests and publishes only the web bundle built from main to the existing Pages URL. The Android and iOS builds run independently. Check `revision.txt` after deployment. The custom bootstrap registers `sw.js` within the project path, versions its own asset cache, and revalidates the launcher. The browser imports legacy localStorage and IndexedDB data only if no Flutter save exists, leaving both sources intact. A browser profile, device installation or different origin has its own save. Never clear site data as an update step.
