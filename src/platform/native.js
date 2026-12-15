// Plugin nativi Capacitor caricati solo nell'app Android/iOS (nel browser non vengono scaricati).
// ATTENZIONE: un plugin Capacitor è un Proxy che risponde a qualsiasi proprietà, anche "then": non va mai restituito
// direttamente da una funzione async (await lo scambierebbe per una Promise). Per questo si restituisce un contenitore.
export const nativeLN = async () => ({ plugin: (await import('@capacitor/local-notifications')).LocalNotifications });
export const nativeFS = async () => { const m = await import('@capacitor/filesystem'); return { Filesystem: m.Filesystem, Directory: m.Directory }; };
export const nativeShare = async () => ({ plugin: (await import('@capacitor/share')).Share });
export const nativeApp = async () => ({ plugin: (await import('@capacitor/app')).App });
