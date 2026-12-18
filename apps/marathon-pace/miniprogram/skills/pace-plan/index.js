const calculatePacePlan = require('./calculate-pace-plan');

const skill = wx.modelContext.createSkill('/skills/pace-plan');
skill.registerAPI('calculatePacePlan', calculatePacePlan);
