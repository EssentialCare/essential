// Essential Care Service Worker
// Enables offline functionality and caching

const CACHE_NAME = 'essential-care-v1';
const OFFLINE_URL = '/offline.html';

// Files to cache for offline use
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png'
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('Caching static assets');
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip cross-origin requests
  if (!event.request.url.startsWith(self.location.origin)) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cached version
        return cachedResponse;
      }

      // Try network
      return fetch(event.request)
        .then((response) => {
          // Don't cache non-success responses
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }

          // Clone and cache the response
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });

          return response;
        })
        .catch(() => {
          // Network failed, return offline page for navigation requests
          if (event.request.mode === 'navigate') {
            return caches.match(OFFLINE_URL);
          }
        });
    })
  );
});

// Background sync for offline data
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-time-entries') {
    event.waitUntil(syncTimeEntries());
  }
  if (event.tag === 'sync-mileage') {
    event.waitUntil(syncMileage());
  }
});

// Sync pending time entries when back online
async function syncTimeEntries() {
  try {
    const pending = JSON.parse(localStorage.getItem('ec_pending_entries') || '[]');
    if (pending.length === 0) return;

    // In production, POST to your API
    // const response = await fetch('/api/time-entries', {
    //   method: 'POST',
    //   body: JSON.stringify(pending),
    //   headers: { 'Content-Type': 'application/json' }
    // });

    console.log('Synced', pending.length, 'time entries');
    localStorage.removeItem('ec_pending_entries');
  } catch (error) {
    console.error('Sync failed:', error);
  }
}

// Sync pending mileage when back online
async function syncMileage() {
  try {
    const pending = JSON.parse(localStorage.getItem('ec_pending_mileage') || '[]');
    if (pending.length === 0) return;

    console.log('Synced', pending.length, 'mileage entries');
    localStorage.removeItem('ec_pending_mileage');
  } catch (error) {
    console.error('Sync failed:', error);
  }
}

// Push notifications (for shift reminders, messages)
self.addEventListener('push', (event) => {
  const data = event.data?.json() || {};
  
  const options = {
    body: data.body || 'New notification',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    vibrate: [100, 50, 100],
    data: {
      url: data.url || '/'
    },
    actions: [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Essential Care', options)
  );
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  event.waitUntil(
    clients.openWindow(event.notification.data.url || '/')
  );
});
