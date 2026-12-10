require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const { User } = require('../models');

const migrate = async () => {
  await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);

  const users = await User.find({}).sort({ createdAt: 1 }).lean();
  const agencyHasSuperAdmin = new Set(
    users.filter((u) => u.role === 'super_admin').map((u) => String(u.agencyId))
  );

  let promotedSuperAdmins = 0;
  let migratedManagers = 0;
  let migratedEditors = 0;

  for (const u of users) {
    const agencyKey = String(u.agencyId);
    if (u.role === 'agency_admin' && !agencyHasSuperAdmin.has(agencyKey)) {
      await User.updateOne({ _id: u._id }, { $set: { role: 'super_admin' } });
      agencyHasSuperAdmin.add(agencyKey);
      promotedSuperAdmins++;
    } else if (u.role === 'team_member') {
      const prof = String(u.profession || '');
      const isManager = /\b(smm|sme|manager|lead|strategist)\b/i.test(prof);
      const nextRole = isManager ? 'manager' : 'editor_designer';
      await User.updateOne({ _id: u._id }, { $set: { role: nextRole } });
      if (isManager) migratedManagers++;
      else migratedEditors++;
    }
  }

  console.log(
    JSON.stringify({
      totalUsers: users.length,
      promotedSuperAdmins,
      migratedManagers,
      migratedEditors,
    })
  );
  await mongoose.disconnect();
};

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});
