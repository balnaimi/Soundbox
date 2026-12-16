(function () {
  'use strict'

  var STORAGE_KEY = 'soundbox-site-lang'
  var dictionaries = new Map()
  var currentLanguage = 'en'
  var latestRelease = null
  var root = document.documentElement

  function readStoredLanguage() {
    try {
      return window.localStorage.getItem(STORAGE_KEY)
    } catch (error) {
      return null
    }
  }

  function storeLanguage(language) {
    try {
      window.localStorage.setItem(STORAGE_KEY, language)
    } catch (error) {
      // Private mode and blocked storage still allow language switching in memory.
    }
  }

  function getByPath(object, path) {
    var current = object
    var parts = String(path).split('.')
    for (var i = 0; i < parts.length; i++) {
      if (current == null || typeof current !== 'object') return undefined
      current = current[parts[i]]
    }
    return current
  }

  function setMeta(attribute, name, content) {
    var element = document.querySelector('meta[' + attribute + '="' + name + '"]')
    if (element && typeof content === 'string') element.setAttribute('content', content)
  }

  async function loadDictionary(language) {
    if (dictionaries.has(language)) return dictionaries.get(language)
    var response = await fetch('./assets/i18n/' + language + '.json', { cache: 'no-cache' })
    if (!response.ok) throw new Error('Unable to load ' + language + ' translations')
    var dictionary = await response.json()
    dictionaries.set(language, dictionary)
    return dictionary
  }

  function updateReleaseLabel() {
    var target = document.querySelector('[data-release-label]')
    if (!target) return
    var dictionary = dictionaries.get(currentLanguage)
    var template = dictionary ? getByPath(dictionary, 'install.version') : undefined
    var fallback = dictionary ? getByPath(dictionary, 'install.versionUnknown') : undefined
    if (latestRelease && latestRelease.version && typeof template === 'string') {
      target.textContent = template.replace(/\{\{\s*version\s*\}\}/g, latestRelease.version)
    } else if (typeof fallback === 'string') {
      target.textContent = fallback
    }
  }

  function applyDictionary(language, dictionary) {
    currentLanguage = language
    root.lang = language
    root.dir = language === 'ar' ? 'rtl' : 'ltr'

    document.querySelectorAll('[data-i18n]').forEach(function (element) {
      var value = getByPath(dictionary, element.getAttribute('data-i18n'))
      if (typeof value === 'string') element.textContent = value
    })

    document.querySelectorAll('[data-i18n-aria-label]').forEach(function (element) {
      var value = getByPath(dictionary, element.getAttribute('data-i18n-aria-label'))
      if (typeof value === 'string') element.setAttribute('aria-label', value)
    })

    document.querySelectorAll('[data-i18n-alt]').forEach(function (element) {
      var value = getByPath(dictionary, element.getAttribute('data-i18n-alt'))
      if (typeof value === 'string') element.setAttribute('alt', value)
    })

    var meta = dictionary.meta || {}
    if (typeof meta.title === 'string') {
      document.title = meta.title
      setMeta('property', 'og:title', meta.title)
      setMeta('name', 'twitter:title', meta.title)
    }
    if (typeof meta.description === 'string') {
      setMeta('name', 'description', meta.description)
      setMeta('property', 'og:description', meta.description)
      setMeta('name', 'twitter:description', meta.description)
    }
    setMeta('property', 'og:locale', language === 'ar' ? 'ar_AR' : 'en_US')

    document.querySelectorAll('.lang-switch [data-lang]').forEach(function (button) {
      var active = button.getAttribute('data-lang') === language
      button.setAttribute('aria-pressed', active ? 'true' : 'false')
    })

    updateReleaseLabel()
  }

  async function setLanguage(language, persist) {
    try {
      var dictionary = await loadDictionary(language)
      applyDictionary(language, dictionary)
      if (persist) storeLanguage(language)
    } catch (error) {
      console.warn('Soundbox: could not switch language', error)
    }
  }

  function attachLanguageControls() {
    document.querySelectorAll('.lang-switch [data-lang]').forEach(function (button) {
      button.addEventListener('click', function () {
        var language = button.getAttribute('data-lang')
        if (language === 'en' || language === 'ar') void setLanguage(language, true)
      })
    })
  }

  async function loadLatestRelease() {
    try {
      var response = await fetch('https://api.github.com/repos/balnaimi/Soundbox/releases/latest', {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' }
      })
      if (!response.ok) return
      var release = await response.json()
      var assets = Array.isArray(release.assets) ? release.assets : []
      var asset = assets.find(function (item) {
        return item && typeof item.name === 'string' && /\.AppImage$/i.test(item.name)
      })
      var url = (asset && asset.browser_download_url) || release.html_url
      var version = typeof release.tag_name === 'string' ? release.tag_name : ''
      if (typeof url === 'string' && url) {
        latestRelease = { version: version, url: url }
        var downloadIds = ['hero-download', 'install-download']
        downloadIds.forEach(function (id) {
          var link = document.getElementById(id)
          if (link) link.setAttribute('href', url)
        })
      }
    } catch (error) {
      // Offline or rate limited: the stable releases/latest links remain usable.
    } finally {
      updateReleaseLabel()
    }
  }

  function attachCopyButton() {
    var button = document.getElementById('copy-command')
    if (!button) return
    var label = button.querySelector('span')
    var command = 'chmod +x soundbox-*.AppImage\n./soundbox-*.AppImage'
    var resetTimer = 0

    function setLabel(key) {
      var dictionary = dictionaries.get(currentLanguage)
      var value = dictionary ? getByPath(dictionary, key) : undefined
      if (label && typeof value === 'string') label.textContent = value
    }

    button.addEventListener('click', async function () {
      var copied = false
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(command)
          copied = true
        }
      } catch (error) {
        copied = false
      }
      if (!copied) {
        try {
          var area = document.createElement('textarea')
          area.value = command
          area.setAttribute('readonly', '')
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          copied = document.execCommand('copy')
          area.remove()
        } catch (error) {
          copied = false
        }
      }
      if (!copied) return
      setLabel('install.copied')
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(function () {
        setLabel('install.copy')
      }, 1800)
    })
  }

  async function init() {
    var stored = readStoredLanguage()
    var initial = stored === 'ar' ? 'ar' : 'en'
    await setLanguage(initial, false)
    attachLanguageControls()
    attachCopyButton()
    void loadLatestRelease()
  }

  void init()
})()
