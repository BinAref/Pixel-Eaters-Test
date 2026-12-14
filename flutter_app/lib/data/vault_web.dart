import 'dart:async';
import 'dart:js_interop';
import 'package:web/web.dart' as web;

Future<JSAny?> requestResult(web.IDBRequest request) {
  final result = Completer<JSAny?>();
  request.onsuccess = ((web.Event _) {
    result.complete(request.result);
  }).toJS;
  request.onerror = ((web.Event _) {
    result.completeError(
      StateError(request.error?.message ?? 'IndexedDB request failed'),
    );
  }).toJS;
  return result.future;
}

Future<web.IDBDatabase> openDatabase(
  String name,
  void Function(web.IDBDatabase) create,
) async {
  final request = web.window.indexedDB.open(name, 1);
  request.onupgradeneeded = ((web.Event _) {
    create(request.result as web.IDBDatabase);
  }).toJS;
  return (await requestResult(request)) as web.IDBDatabase;
}

Future<web.IDBDatabase> _open() => openDatabase(
  'pixel-eaters-flutter',
  (db) => db.createObjectStore('player'),
);
Future<String?> readSave() async {
  final db = await _open();
  try {
    final value = await requestResult(
      db.transaction('player'.toJS).objectStore('player').get('v1'.toJS),
    );
    return (value as JSString?)?.toDart;
  } finally {
    db.close();
  }
}

Future<void> writeSave(String json) async {
  final db = await _open();
  try {
    final tx = db.transaction('player'.toJS, 'readwrite'),
        done = Completer<void>();
    tx.oncomplete = ((web.Event _) {
      done.complete();
    }).toJS;
    tx.onabort = ((web.Event _) {
      done.completeError(StateError(tx.error?.message ?? 'Save aborted'));
    }).toJS;
    tx.objectStore('player').put(json.toJS, 'v1'.toJS);
    await done.future;
  } finally {
    db.close();
  }
}
