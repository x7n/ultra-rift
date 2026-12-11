export const aftershock = {
  id: 'aftershock',
  name: 'Aftershock',
  entry: 'relay',
  weapons: { arc: { name: 'Arc wrench', attack: 4, defense: -3, speed: 1 } },
  maps: {
    relay: {
      name: 'Abandoned Relay', time: '04:10', start: [2, 4],
      objects: {
        relayLoot: { at: [5, 4], kind: 'loot', weapon: 'arc' },
        relayTerminal: { at: [10, 4], kind: 'terminal', label: 'Disable the backup relay' },
        relayExit: { at: [13, 4], kind: 'door', to: 'extractor', requires: ['relayTerminal'] }
      }
    }
  },
  missions: { relay: [{ ids: ['relayTerminal'], label: 'Disable the backup relay' }] }
};
