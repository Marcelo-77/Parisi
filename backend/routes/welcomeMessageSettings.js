const express = require('express');
const welcomeMessageSettingsService = require('../services/welcomeMessageSettingsService');
const companyService = require('../services/companyService');
const funcionarioServiceDB = require('../services/funcionarioServiceDB');
const {
  getSessionUserId,
  isRootSession
} = require('../middleware/auth');

const router = express.Router();

async function resolveCompanyId(req) {
  if (isRootSession(req)) {
    const companies = await companyService.list({});
    return companies[0]?.id || null;
  }

  const userId = getSessionUserId(req);
  if (!userId) return null;

  const funcionario = await funcionarioServiceDB.buscarPorId(userId);
  const profile = typeof funcionario?.toJSON === 'function' ? funcionario.toJSON() : funcionario;
  return profile?.companyId || null;
}

router.get('/', async (req, res) => {
  try {
    const companyId = await resolveCompanyId(req);
    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'A logged-in company is required for Message Welcome Back.'
      });
    }

    const company = await companyService.findById(companyId);
    const data = await welcomeMessageSettingsService.getSettings(companyId);
    res.json({
      success: true,
      data: {
        ...data,
        companyName: company?.name || null
      }
    });
  } catch (error) {
    console.error('Welcome message settings read error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Error loading Message Welcome Back'
    });
  }
});

router.put('/', async (req, res) => {
  try {
    const companyId = await resolveCompanyId(req);
    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'A logged-in company is required for Message Welcome Back.'
      });
    }

    const company = await companyService.findById(companyId);
    const data = await welcomeMessageSettingsService.updateSettings(companyId, req.body || {});
    res.json({
      success: true,
      message: 'Message Welcome Back saved.',
      data: {
        ...data,
        companyName: company?.name || null
      }
    });
  } catch (error) {
    console.error('Welcome message settings update error:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Error saving Message Welcome Back'
    });
  }
});

module.exports = router;
