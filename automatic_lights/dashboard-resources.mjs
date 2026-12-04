const prefix = '/local/automatic-lights-app/'
const modules = new Set(['automatic-lights.js','automatic-light-zone.js','automatic-lights-simulation.js'])

function ownedPath(url) {
  if (typeof url !== 'string' || !url.startsWith(prefix)) return null
  const path = url.split(/[?#]/)[0]
  return modules.has(path.slice(prefix.length)) ? path : null
}

// Only manage the app's exact local module paths. Never edit dashboard layouts.
export async function registerDashboardResources(ha, urls) {
  try {
    const info = await ha.call('lovelace/info')
    if (info.resource_mode === 'yaml') return {state:'yaml'}
    if (info.resource_mode !== 'storage') return {state:'unavailable'}
    const existing = await ha.call('lovelace/resources')
    let created = 0, updated = 0
    for (const url of urls) {
      const path = ownedPath(url)
      if (!path) throw new Error('Unexpected dashboard resource URL')
      const matches = existing.filter(item => ownedPath(item.url) === path)
      // Do not delete user-created duplicates; report them for explicit review.
      if (matches.length > 1) return {state:'duplicates',created,updated}
    }
    for (const url of urls) {
      const current = existing.find(item => ownedPath(item.url) === ownedPath(url))
      if (!current) {
        await ha.call('lovelace/resources/create',{url,res_type:'module'})
        created++
      } else if (current.url !== url || current.type !== 'module') {
        await ha.call('lovelace/resources/update',{resource_id:current.id,url,res_type:'module'})
        updated++
      }
    }
    const verified = await ha.call('lovelace/resources')
    const complete = urls.every(url => verified.some(item => item.url === url && item.type === 'module'))
    return {state:complete ? 'registered' : 'error',created,updated}
  } catch {
    // Installation may succeed while HA is starting or disconnected. Allow retry.
    return {state:'error'}
  }
}
