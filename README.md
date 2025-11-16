# knight-smp-bot
KNIGHT SMP DISCORD BOT [NO WIPE]
// bot.js — Knight SMP all-in-one (NO WIPE mode)
require('dotenv').config();
const fs = require('fs');
const { Client, GatewayIntentBits, Partials, PermissionsBitField, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');

const DB_FILE = 'roles.json';
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify({}, null, 2));
let roleDB = JSON.parse(fs.readFileSync(DB_FILE));

// In-memory wagers store (simple)
const wagers = {}; // key: wagerId -> {challengerId, targetId, amount, channelId}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel, Partials.GuildMember]
});

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(roleDB, null, 2));
}

// ---------- utilities ----------
async function ensureRole(guild, opts) {
  let r = guild.roles.cache.find(x => x.name === opts.name);
  if (!r) {
    r = await guild.roles.create({ name: opts.name, color: opts.color || 'Grey', permissions: opts.permissions || [] });
  }
  return r;
}

async function ensureCategory(guild, name) {
  let cat = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === name);
  if (!cat) {
    cat = await guild.channels.create({ name, type: ChannelType.GuildCategory });
  }
  return cat;
}

async function ensureChannel(guild, name, type = ChannelType.GuildText, parent = null, opts = {}) {
  let ch = guild.channels.cache.find(c => c.name === name && c.type === type);
  if (!ch) {
    const createOpts = { name, type, ...opts };
    if (parent) createOpts.parent = parent.id ?? parent;
    ch = await guild.channels.create(createOpts);
  } else {
    // move to parent if given and different
    if (parent && ch.parentId !== (parent.id ?? parent)) {
      try { await ch.setParent(parent.id ?? parent); } catch {}
    }
  }
  return ch;
}

// ---------- Role restore (leave/save) ----------
client.on('guildMemberRemove', async member => {
  try {
    const roles = member.roles.cache.filter(r => r.id !== member.guild.id).map(r => r.id);
    roleDB[member.id] = roles;
    saveDB();
    console.log(`Saved roles for ${member.user.tag}`);
  } catch (e) { console.error('save roles error', e); }
});

client.on('guildMemberAdd', async member => {
  try {
    // restore roles if stored
    const stored = roleDB[member.id];
    if (stored && stored.length) {
      for (const roleId of stored) {
        const role = member.guild.roles.cache.get(roleId);
        if (role) {
          try { await member.roles.add(role); } catch (e) { /* ignore */ }
        }
      }
      console.log(`Restored roles for ${member.user.tag}`);
    }

    // send welcome embed to existing welcome channel (try names)
    const welcomeChannelNames = ['📜welcome','🌟│welcome','welcome','🌟welcome','📢welcome'];
    let channel = null;
    for (const n of welcomeChannelNames) {
      channel = member.guild.channels.cache.find(c => c.name === n && c.type === ChannelType.GuildText);
      if (channel) break;
    }
    // fallback find channel with "welcome" in name
    if (!channel) channel = member.guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name.includes('welcome'));
    if (!channel) {
      // try to create information category and a welcome channel later via setup command if desired
    } else {
      const embed = new EmbedBuilder()
        .setTitle(`🎉 Welcome to Knight SMP, ${member.user.username}!`)
        .setDescription(
`Greetings, brave Knight! 🛡️⚔️
Check the rules and server updates to get started.
**Server IP:** 152.228.223.134:6070
**Server:** Knight SMP`
        )
        .setColor('Purple')
        .setTimestamp();
      channel.send({ embeds: [embed] }).catch(() => {});
    }
  } catch (e) { console.error(e); }
});

// ---------- Safe setup (no delete) ----------
client.on('messageCreate', async message => {
  if (!message.guild) return;
  if (message.author.bot) return;

  const content = message.content.trim();

  // simple ping
  if (content === '!ping') return message.reply('Pong! Bot is online ✅');

  // Admin-only safe setup: will only CREATE missing roles/categories/channels, not delete
  if (content === '!setup') {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return message.reply('You need Administrator permission to run setup.');
    }

    await message.reply('⚙️ Running safe setup (will only create missing roles/channels)...');

    const guild = message.guild;

    // Roles to ensure
    const roleDefs = [
      { name: 'Admin', color: 'Red', permissions: [PermissionsBitField.Flags.Administrator] },
      { name: 'Manager', color: 'Orange', permissions: [PermissionsBitField.Flags.ManageMessages, PermissionsBitField.Flags.ManageChannels, PermissionsBitField.Flags.KickMembers, PermissionsBitField.Flags.BanMembers] },
      { name: 'Moderator', color: 'Blue', permissions: [PermissionsBitField.Flags.ManageMessages] },
      { name: 'Knight', color: 'Purple' },
      { name: 'VIP', color: 'Gold' },
      { name: 'Donator', color: 'Aqua' },
      { name: 'Member', color: 'Green' },
      { name: 'Muted', color: 'Grey' }
    ];

    for (const rd of roleDefs) {
      await ensureRole(guild, rd);
    }

    // Categories & Channels
    const infoCat = await ensureCategory(guild, '📚Information');
    await ensureChannel(guild, '📜rules', ChannelType.GuildText, infoCat);
    await ensureChannel(guild, '🎬highlights', ChannelType.GuildText, infoCat);
    await ensureChannel(guild, '🎉events', ChannelType.GuildText, infoCat);
    await ensureChannel(guild, '📊polls', ChannelType.GuildText, infoCat);
    await ensureChannel(guild, '🆕server-updates', ChannelType.GuildText, infoCat);
    await ensureChannel(guild, '👋introductions', ChannelType.GuildText, infoCat);
    await ensureChannel(guild, '📝how-to-play', ChannelType.GuildText, infoCat);

    const supportCat = await ensureCategory(guild, '🛠Support');
    await ensureChannel(guild, 'ℹ️server-info', ChannelType.GuildText, supportCat);
    await ensureChannel(guild, '🎫tickets', ChannelType.GuildText, supportCat);

    const chatCat = await ensureCategory(guild, '💬Community Chat');
    await ensureChannel(guild, '💬general-chat', ChannelType.GuildText, chatCat);
    await ensureChannel(guild, '🗯️off-topic', ChannelType.GuildText, chatCat);
    await ensureChannel(guild, '⌨️command-discussion', ChannelType.GuildText, chatCat);
    await ensureChannel(guild, '🤝help-zone', ChannelType.GuildText, chatCat);
    await ensureChannel(guild, '❤️-knightsmp-chat', ChannelType.GuildText, chatCat); // DiscordSRV hook target

    const staffCat = await ensureCategory(guild, '🛡️Staff Team');
    const staffChan = await ensureChannel(guild, '🛠│staff-chat', ChannelType.GuildText, staffCat, {
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        // allow Admin/Manager/Moderator later after ensureRole - find ids
      ]
    });

    // After roles exist, patch staff permissions (safe)
    const adminRole = guild.roles.cache.find(r => r.name === 'Admin');
    const managerRole = guild.roles.cache.find(r => r.name === 'Manager');
    const modRole = guild.roles.cache.find(r => r.name === 'Moderator');
    if (staffChan) {
      const overwrites = [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] }
      ];
      if (adminRole) overwrites.push({ id: adminRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] });
      if (managerRole) overwrites.push({ id: managerRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] });
      if (modRole) overwrites.push({ id: modRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] });
      try { await staffChan.permissionOverwrites.set(overwrites); } catch (e) {}
    }

    const forumCat = await ensureCategory(guild, '🏰Forums / Trading');
    await ensureChannel(guild, '💡suggestions', ChannelType.GuildText, forumCat);
    await ensureChannel(guild, '💰market', ChannelType.GuildText, forumCat);
    await ensureChannel(guild, '⚔️teams-clans', ChannelType.GuildText, forumCat);

    const vcCat = await ensureCategory(guild, '🎤Voice Channels');
    await ensureChannel(guild, 'General', ChannelType.GuildVoice, vcCat);
    await ensureChannel(guild, 'Team 1', ChannelType.GuildVoice, vcCat);
    await ensureChannel(guild, 'Team 2', ChannelType.GuildVoice, vcCat);
    await ensureChannel(guild, '🎵Music', ChannelType.GuildVoice, vcCat);

    const duoCat = await ensureCategory(guild, '🏹Duos / Private Rooms');
    await ensureChannel(guild, 'Create Room', ChannelType.GuildVoice, duoCat);

    return message.reply('✅ Safe setup complete — missing roles & channels created. No existing channels/roles were deleted.');
  }

  // ---------- Ticket panel command ----------
  if (content === '!ticketpanel') {
    const supportChannel = message.guild.channels.cache.find(c => c.name === '🎫tickets' || c.name.includes('ticket'));
    if (!supportChannel) return message.reply('No tickets channel found. Run `!setup` (admin) to create.');

    const ticketEmbed = new EmbedBuilder()
      .setTitle('Knight SMP Support 🎟️')
      .setDescription('Click below to create a support ticket.')
      .setColor('Blue');

    const row = new ActionRowBuilder()
      .addComponents(
        new ButtonBuilder().setCustomId('create_ticket').setLabel('🎫 Create Ticket').setStyle(ButtonStyle.Primary)
      );

    return supportChannel.send({ embeds: [ticketEmbed], components: [row] });
  }

  // ---------- Wager command (simple) ----------
  // usage: !wager @user 100
  if (content.startsWith('!wager ')) {
    const parts = content.split(' ').filter(Boolean);
    if (parts.length < 3) return message.reply('Usage: `!wager @user amount`');

    const mention = message.mentions.users.first();
    const amount = parseInt(parts[2]);
    if (!mention || !amount || amount <= 0) return message.reply('Mention a user and a valid positive amount.');

    const wagerId = Date.now().toString();
    wagers[wagerId] = { challengerId: message.author.id, targetId: mention.id, amount, channelId: message.channel.id };

    const row = new ActionRowBuilder()
      .addComponents(
        new ButtonBuilder().setCustomId(`w_accept_${wagerId}`).setLabel('Accept').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`w_decline_${wagerId}`).setLabel('Decline').setStyle(ButtonStyle.Danger)
      );

    const embed = new EmbedBuilder()
      .setTitle('Wager Challenge')
      .setDescription(`<@${message.author.id}> has challenged <@${mention.id}> for **${amount}** hearts/coins.\n\n<@${mention.id}>, accept or decline.`)
      .setColor('Gold');

    await message.channel.send({ embeds: [embed], components: [row] });
    return message.reply('Wager sent — waiting for response.');
  }

});

// ---------- interactions (buttons) ----------
client.on('interactionCreate', async interaction => {
  if (interaction.isButton()) {
    // Ticket create
    if (interaction.customId === 'create_ticket') {
      const guild = interaction.guild;
      const ticketName = `ticket-${interaction.user.username}`.slice(0, 90);
      const ticketChannel = await guild.channels.create({
        name: ticketName,
        type: ChannelType.GuildText,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }
        ]
      });
      const embed = new EmbedBuilder().setTitle('Ticket').setDescription('Staff will join shortly.').setColor('Green');
      await ticketChannel.send({ content: `<@${interaction.user.id}>`, embeds: [embed] });
      await interaction.reply({ content: `✅ Ticket created: ${ticketChannel}`, ephemeral: true });
      return;
    }

    // Wager buttons
    if (interaction.customId.startsWith('w_accept_') || interaction.customId.startsWith('w_decline_')) {
      const [action, , wagerId] = interaction.customId.split('_'); // action = w or something
      const full = interaction.customId;
      const parts = full.split('_');
      const act = parts[1]; // accept or decline
      const id = parts.slice(2).join('_'); // wagerId

      const w = wagers[id];
      if (!w) return interaction.reply({ content: 'Wager not found or expired.', ephemeral: true });

      if (interaction.user.id !== w.targetId) return interaction.reply({ content: 'Only the challenged player can accept or decline.', ephemeral: true });

      if (act === 'accept') {
        await interaction.update({ content: `⚔️ <@${w.targetId}> accepted the wager vs <@${w.challengerId}> for ${w.amount}!`, embeds: [], components: [] });
        // resolution placeholder: integrate with server economy/hearts to transfer on actual duel result
        delete wagers[id];
      } else {
        await interaction.update({ content: `❌ <@${w.targetId}> declined the wager.`, embeds: [], components: [] });
        delete wagers[id];
      }
      return;
    }

  }

  // other interactions...
});

// ---------- ready ----------
client.on('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
  console.log('Safe setup mode (no deletes). Use !setup (admin) to create missing roles/channels.');
});

// ---------- login ----------
const token = process.env.THE_KNIGHT_BOT_TOKEN;
if (!token) {
  console.error('Missing THE_KNIGHT_BOT_TOKEN in environment.');
  process.exit(1);
