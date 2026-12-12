export const maps = {
  holding: {
    name: 'Specimen Holding', time: '03:12', start: [2, 4], walls: [[11, 1], [11, 7]],
    objects: {
      holdingBaton: { at: [4, 3], kind: 'loot', weapon: 'baton' },
      holdingShield: { at: [4, 5], kind: 'loot', weapon: 'shield' },
      holdingGuard: { at: [8, 4], kind: 'guard' },
      holdingExit: { at: [13, 4], kind: 'door', to: 'elevator', requires: ['holdingGuard'] }
    }
  },
  maintenance: {
    name: 'Power Maintenance', time: '03:26', start: [2, 4], walls: [[6, 2], [6, 6]],
    objects: {
      maintenanceBaton: { at: [4, 5], kind: 'loot', weapon: 'baton' },
      maintenanceShield: { at: [4, 3], kind: 'loot', weapon: 'shield' },
      maintenanceGuard: { at: [8, 4], kind: 'guard' },
      maintenanceExit: { at: [13, 4], kind: 'door', to: 'elevator', requires: ['maintenanceGuard'] }
    }
  },
  elevator: {
    name: 'Freight Elevator', time: '03:41', start: [2, 4],
    objects: {
      partner: { at: [6, 4], kind: 'partner' },
      elevatorExit: { at: [13, 4], kind: 'door', to: 'extractor', requires: ['partner'] }
    }
  },
  extractor: {
    name: 'Extractor Core', time: '03:48', start: [2, 4],
    objects: {
      power: { at: [5, 2], kind: 'terminal', label: 'Cut extractor power' },
      cages: { at: [8, 6], kind: 'terminal', label: 'Free the creatures' },
      evidence: { at: [10, 2], kind: 'terminal', label: 'Copy the research logs' },
      escape: { at: [13, 4], kind: 'terminal', label: 'Escape Ultra Corporation', requires: ['power', 'cages', 'evidence'] }
    }
  }
};
