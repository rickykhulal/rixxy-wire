// RIXXY MODZ Discord bot.
// Owner only: make keys, ban, unban, list. Auto setup makes the channels.
// Runs on its own. It does not touch RIXXY Guard.
import {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} from "discord.js";
import { makeRecord, randomKey } from "./license.js";
import { getKey, putKey, allKeys, getConfig, addEvent } from "./store.js";

const TOKEN = process.env.DISCORD_BOT_TOKEN || "";
const GUILD_ID = process.env.DISCORD_GUILD_ID || "";
const OWNER_ID = process.env.DISCORD_OWNER_ID || "";
const PANEL_URL = process.env.PANEL_URL || "";

// Channel names the bot makes with /setup. Kept apart from RIXXY Guard.
export const CHANNELS = {
  keys: "wire-keys",
  logs: "wire-logs",
  panel: "wire-panel"
};

const isOwner = (id) => Boolean(OWNER_ID) && id === OWNER_ID;

// ---- key text -------------------------------------------------------------

const PLAN_DAYS = { "1d": 1, "7d": 7, "30d": 30, "permanent": 0 };

function expiryText(record) {
  if (record.days === 0 || record.expiresAt === null) return "permanent";
  return new Date(record.expiresAt).toISOString().slice(0, 10);
}

// Make one key and save it. Returns the record.
export function createKey({ days = 30, note = "", deviceLimit = 1, lockDevice = true, custom = "" }) {
  let key = String(custom || "").trim().toUpperCase();
  if (key) {
    if (getKey(key)) throw new Error("That key already exists.");
  } else {
    do {
      key = randomKey("RIXXY");
    } while (getKey(key));
  }
  const record = putKey(makeRecord({ key, days, note, deviceLimit, lockDevice }));
  addEvent({ type: "key.created", key, days, note, source: "discord" });
  return record;
}

export function banKey(key, reason = "") {
  const record = getKey(key);
  if (!record) return null;
  record.status = "banned";
  record.note = reason || record.note;
  putKey(record);
  addEvent({ type: "key.banned", key, reason, source: "discord" });
  return record;
}

export function unbanKey(key) {
  const record = getKey(key);
  if (!record) return null;
  record.status = "active";
  putKey(record);
  addEvent({ type: "key.unbanned", key, source: "discord" });
  return record;
}

export function revokeKey(key) {
  const record = getKey(key);
  if (!record) return null;
  record.status = "revoked";
  putKey(record);
  addEvent({ type: "key.revoked", key, source: "discord" });
  return record;
}

// ---- setup ----------------------------------------------------------------

async function runSetup(guild) {
  const made = [];

  async function ensureChannel(name, topic) {
    let ch = guild.channels.cache.find((c) => c.name === name && c.type === 0);
    if (ch) return ch;
    ch = await guild.channels.create({
      name,
      type: 0,
      topic,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: guild.client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory
          ]
        }
      ]
    });
    made.push(ch.name);
    return ch;
  }

  const keys = await ensureChannel(CHANNELS.keys, "Owner key generation. RIXXY MODZ WIRE");
  const logs = await ensureChannel(CHANNELS.logs, "Key log. Every key made, used or banned.");
  const panel = await ensureChannel(CHANNELS.panel, "Backend panel link and status.");

  // Owner can see the private channels.
  for (const ch of [keys, logs, panel]) {
    await ch.permissionOverwrites
      .edit(OWNER_ID, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true
      })
      .catch(() => {});
  }

  return { made, keys, logs, panel };
}

// ---- bot ------------------------------------------------------------------

export function startBot() {
  if (!TOKEN) {
    console.log("[bot] off: DISCORD_BOT_TOKEN not set");
    return null;
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent
    ],
    partials: [Partials.Channel]
  });

  client.once("clientReady", async () => {
    console.log(`[bot] online as ${client.user.tag}`);
    if (GUILD_ID) await registerCommands(client);
  });

  client.on("interactionCreate", async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) return await onCommand(client, interaction);
      if (interaction.isButton()) return await onButton(interaction);
      if (interaction.isModalSubmit()) return await onModal(interaction);
    } catch (err) {
      console.error("[bot]", err.message);
      const reply = { content: `Error: ${err.message}`, ephemeral: true };
      if (interaction.deferred || interaction.replied) await interaction.followUp(reply).catch(() => {});
      else await interaction.reply(reply).catch(() => {});
    }
  });

  client.login(TOKEN).catch((err) => console.error("[bot] login failed:", err.message));
  return client;
}

async function registerCommands(client) {
  const cmds = [
    new SlashCommandBuilder()
      .setName("setup")
      .setDescription("Make the RIXXY MODZ WIRE channels")
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    new SlashCommandBuilder()
      .setName("key")
      .setDescription("Make a key (owner only)")
      .addStringOption((o) =>
        o
          .setName("plan")
          .setDescription("How long the key lasts")
          .setRequired(true)
          .addChoices(
            { name: "1 day", value: "1d" },
            { name: "7 days", value: "7d" },
            { name: "30 days", value: "30d" },
            { name: "Permanent", value: "permanent" }
          )
      )
      .addIntegerOption((o) =>
        o.setName("devices").setDescription("How many devices can use it").setMinValue(1).setMaxValue(5)
      )
      .addStringOption((o) => o.setName("note").setDescription("Name of the buyer")),
    new SlashCommandBuilder()
      .setName("ban")
      .setDescription("Ban a key (owner only)")
      .addStringOption((o) => o.setName("key").setDescription("The key").setRequired(true))
      .addStringOption((o) => o.setName("reason").setDescription("Why")),
    new SlashCommandBuilder()
      .setName("unban")
      .setDescription("Unban a key (owner only)")
      .addStringOption((o) => o.setName("key").setDescription("The key").setRequired(true)),
    new SlashCommandBuilder()
      .setName("revoke")
      .setDescription("Revoke a key (owner only)")
      .addStringOption((o) => o.setName("key").setDescription("The key").setRequired(true)),
    new SlashCommandBuilder()
      .setName("keyinfo")
      .setDescription("Show one key (owner only)")
      .addStringOption((o) => o.setName("key").setDescription("The key").setRequired(true)),
    new SlashCommandBuilder()
      .setName("keys")
      .setDescription("Show the last keys (owner only)"),
    new SlashCommandBuilder()
      .setName("panel")
      .setDescription("Show the backend panel link (owner only)")
  ].map((c) => c.toJSON());

  const rest = new REST({ version: "10" }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body: cmds });
  console.log(`[bot] ${cmds.length} commands registered`);
}

function keyEmbed(record, title = "New key") {
  return new EmbedBuilder()
    .setTitle(title)
    .setColor(0x39ff14)
    .addFields(
      { name: "Key", value: `\`${record.key}\``, inline: false },
      { name: "Plan", value: record.days === 0 ? "Permanent" : `${record.days} day(s)`, inline: true },
      { name: "Expiry", value: expiryText(record), inline: true },
      { name: "Devices", value: String(record.deviceLimit || 0), inline: true },
      { name: "Status", value: record.status, inline: true },
      { name: "Note", value: record.note || "-", inline: true }
    )
    .setFooter({ text: "RIXXY MODZ WIRE" })
    .setTimestamp();
}

async function onCommand(client, interaction) {
  const name = interaction.commandName;

  if (name === "setup") {
    if (!isOwner(interaction.user.id)) {
      return interaction.reply({ content: "Owner only.", ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    const out = await runSetup(interaction.guild);
    return interaction.editReply(
      `Setup done. Made: ${out.made.length ? out.made.join(", ") : "nothing new"}. ` +
        `Channels: <#${out.keys.id}>, <#${out.logs.id}>, <#${out.panel.id}>.`
    );
  }

  if (!isOwner(interaction.user.id)) {
    return interaction.reply({ content: "Owner only.", ephemeral: true });
  }

  if (name === "key") {
    const plan = interaction.options.getString("plan");
    const devices = interaction.options.getInteger("devices") || 1;
    const note = interaction.options.getString("note") || "";
    const record = createKey({ days: PLAN_DAYS[plan], note, deviceLimit: devices, lockDevice: true });
    await postLog(client, keyEmbed(record, "New key"));
    return interaction.reply({ embeds: [keyEmbed(record)] });
  }

  if (name === "ban" || name === "unban" || name === "revoke") {
    const raw = interaction.options.getString("key").trim().toUpperCase();
    const record =
      name === "ban"
        ? banKey(raw, interaction.options.getString("reason") || "")
        : name === "unban"
          ? unbanKey(raw)
          : revokeKey(raw);
    if (!record) return interaction.reply({ content: "No such key.", ephemeral: true });
    await postLog(client, keyEmbed(record, `Key ${record.status}`));
    return interaction.reply({ embeds: [keyEmbed(record, `Key ${record.status}`)] });
  }

  if (name === "keyinfo") {
    const raw = interaction.options.getString("key").trim().toUpperCase();
    const record = getKey(raw);
    if (!record) return interaction.reply({ content: "No such key.", ephemeral: true });
    const devices = (record.devices || []).map((d) => `\`${d.id.slice(0, 12)}…\``).join(", ") || "none";
    const embed = keyEmbed(record, "Key info").addFields({ name: "Used on", value: devices });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  if (name === "keys") {
    const list = allKeys()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 15);
    if (!list.length) return interaction.reply({ content: "No keys yet.", ephemeral: true });
    const lines = list.map(
      (r) => `\`${r.key}\` — ${r.status} — ${expiryText(r)} — ${r.devices?.length || 0} device(s)`
    );
    return interaction.reply({ content: lines.join("\n").slice(0, 1900), ephemeral: true });
  }

  if (name === "panel") {
    const c = getConfig();
    const text = PANEL_URL
      ? `Panel: ${PANEL_URL}/admin`
      : "PANEL_URL is not set on the server.";
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("wire_new_key")
        .setLabel("Make key")
        .setStyle(ButtonStyle.Success)
    );
    return interaction.reply({
      content: `${text}\nMaintenance: ${c.maintenance ? "ON" : "off"}\nKeys: ${allKeys().length}`,
      components: PANEL_URL ? [row] : [],
      ephemeral: true
    });
  }
}

async function onButton(interaction) {
  if (interaction.customId !== "wire_new_key") return;
  if (!isOwner(interaction.user.id)) {
    return interaction.reply({ content: "Owner only.", ephemeral: true });
  }
  const modal = new ModalBuilder().setCustomId("wire_key_modal").setTitle("New key");
  modal.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("plan")
        .setLabel("Plan: 1d, 7d, 30d or permanent")
        .setStyle(TextInputStyle.Short)
        .setValue("30d")
        .setRequired(true)
    ),
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("note")
        .setLabel("Buyer name (optional)")
        .setStyle(TextInputStyle.Short)
        .setRequired(false)
    )
  );
  return interaction.showModal(modal);
}

async function onModal(interaction) {
  if (interaction.customId !== "wire_key_modal") return;
  if (!isOwner(interaction.user.id)) {
    return interaction.reply({ content: "Owner only.", ephemeral: true });
  }
  const plan = (interaction.fields.getTextInputValue("plan") || "30d").trim().toLowerCase();
  const note = interaction.fields.getTextInputValue("note") || "";
  const days = PLAN_DAYS[plan] ?? 30;
  const record = createKey({ days, note, deviceLimit: 1, lockDevice: true });
  await postLog(interaction.client, keyEmbed(record, "New key"));
  return interaction.reply({ embeds: [keyEmbed(record)] });
}

// Copy the key to the log channel.
async function postLog(client, embed) {
  if (!GUILD_ID) return;
  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild) return;
  const ch = guild.channels.cache.find((c) => c.name === CHANNELS.logs && c.type === 0);
  if (!ch) return;
  await ch.send({ embeds: [embed] }).catch(() => {});
}
