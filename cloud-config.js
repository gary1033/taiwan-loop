// Public Appwrite web settings. The browser never receives an API key.
// Local development only contacts the explicitly started loopback test site.
export const emulated=location.origin==='http://127.0.0.1:4188'
export const config=emulated?{project:'loop-local',endpoint:location.origin+'/v1'}:
  location.origin==='https://gary1033.github.io'&&location.pathname.startsWith('/taiwan-loop/')?
    {project:'6b33b86ed13b13c8d4fa',endpoint:'https://sgp.cloud.appwrite.io/v1'}:null
