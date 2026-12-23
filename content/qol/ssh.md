# SSH access

## What does secureblue enable by default?

| Setting | On a fresh install |
| --- | --- |
| SSH client | You can connect to other computers right away. |
| SSH server | Installed but masked. It can’t start until you unmask it. |
| Firewall | Blocks incoming SSH in the default desktop zone. |

For a local VM, you can use the [serial console](virtual-machines.md#how-do-i-use-a-serial-console) without opening a port. To connect over SSH, [forward a port to the VM](#how-do-i-ssh-into-a-user-session-vm) first.

## How do I enable SSH on secureblue?

Replace the example hostname and account name with your own before running these commands. In this example, `ssh demo` signs you in as `demo` on `secureblue-demo`. You’ll create a key just for this computer and use the remote account’s password once to copy the public key.

### Before you start

Run `ip -br -4 addr` on both computers. Use your own IP addresses in place of these examples.

- **Local computer (client)** · You’ll connect from `192.0.2.20`.
- **Remote computer (server)** · A fresh secureblue install at `192.0.2.50` with no important data. Sign in directly as `demo` with a password unique to this account.

### Create a dedicated key on your local computer

You’ll create two files in `~/.ssh`. Keep `secureblue-demo` private. Only `secureblue-demo.pub` goes to the remote computer.

**Keep existing keys.** Answer `n` to any overwrite prompt. If this pair is already dedicated to this computer, skip to the check below. If either filename belongs to another key, use a different name throughout.

Run this once and choose a passphrase to protect your private key.

```
mkdir -p -m 700 ~/.ssh &&
ssh-keygen -t mldsa44-ed25519 \
  -f ~/.ssh/secureblue-demo \
  -C demo@secureblue-demo
```

Check the public key on your local computer.

```
ssh-keygen -lf ~/.ssh/secureblue-demo.pub
```

Continue only if the line ends in `(MLDSA44-ED25519)`.

### Configure your local computer

Open your SSH settings. Keep your existing entries.

```
vim ~/.ssh/config
```

Press `i` and paste this [host entry](https://man.openbsd.org/ssh_config.5#Host) before any `Host *` defaults. If you already use the shortcut `demo`, choose a different shortcut throughout.

Set `HostName` to the **remote computer’s IP address** and `User` to your username there. Use the private key filename without `.pub` for `IdentityFile`.

```
# secureblue-demo
Host demo
    HostName 192.0.2.50
    User demo
    IdentityFile ~/.ssh/secureblue-demo
    IdentitiesOnly yes
    PreferredAuthentications publickey
    ForwardAgent no
    ForwardX11 no
    ClearAllForwardings yes
    UpdateHostKeys no

    HostKeyAlgorithms ssh-mldsa44-ed25519
    PubkeyAcceptedAlgorithms ssh-mldsa44-ed25519
    KexAlgorithms mlkem768x25519-sha256
    Ciphers aes256-gcm@openssh.com
    MACs -*
    IPQoS cs2 cs0
    ServerAliveInterval 60
    ServerAliveCountMax 2
    TCPKeepAlive no
```

These [settings](https://man.openbsd.org/ssh_config.5#ForwardAgent) turn off agent, X11 and port forwarding for this connection.

Save with `Esc`, `:wq`, `Enter`. Check which account, address and key SSH will use.

```
ssh -G demo | grep -E '^(user|hostname|identityfile) '
```

Check that `user` and `hostname` match the values you entered. You should see one `identityfile` pointing to your dedicated key.

### Create a host key on the remote computer

Switch to the **remote computer**. The host key identifies this computer when you connect. **If asked to overwrite an existing host key, answer `n`** and keep that key.

```
run0 ssh-keygen -t mldsa44-ed25519 -N '' -f /etc/ssh/ssh_host_mldsa44_ed25519_key
run0 restorecon /etc/ssh/ssh_host_mldsa44_ed25519_key{,.pub}
```

Keep the host key’s fingerprint starting with `SHA256:` for your first connection.

```
run0 ssh-keygen -lf /etc/ssh/ssh_host_mldsa44_ed25519_key.pub
```

### Configure the remote computer

**This replaces the remote computer’s SSH server settings for all users**, including Fedora’s SSH crypto policy. Back up the original and open a new file in Vim. Stop if a command fails.

```
run0 cp -p --update=none /etc/ssh/sshd_config /etc/ssh/sshd_config.bak.default &&
  run0edit --editor /usr/bin/vim /etc/ssh/sshd_config.new
```

Press `i` and paste the block below. It requires a key and blocks root login and forwarding. Leave `# AllowUsers demo` commented so other accounts with authorized keys can also sign in.

```
# AllowUsers demo
PermitRootLogin no
AuthenticationMethods publickey
PubkeyAuthentication yes
AuthorizedKeysFile .ssh/authorized_keys
PasswordAuthentication no
KbdInteractiveAuthentication no
GSSAPIAuthentication no
DisableForwarding yes
MaxAuthTries 1
LoginGraceTime 60s

HostKey /etc/ssh/ssh_host_mldsa44_ed25519_key
HostKeyAlgorithms ssh-mldsa44-ed25519
PubkeyAcceptedAlgorithms ssh-mldsa44-ed25519
KexAlgorithms mlkem768x25519-sha256
Ciphers aes256-gcm@openssh.com
MACs -*

UsePAM yes
SyslogFacility AUTHPRIV
PrintMotd no
AcceptEnv COLORTERM
Subsystem sftp /usr/libexec/openssh/sftp-server
IPQoS cs2 cs0
TCPKeepAlive no
ClientAliveInterval 60
ClientAliveCountMax 2
```

Save and exit Vim. Check the settings and host key before replacing `sshd_config`.

```
run0 chmod 600 /etc/ssh/sshd_config.new &&
  run0 /usr/bin/sshd -t -f /etc/ssh/sshd_config.new &&
  run0 mv -Z /etc/ssh/sshd_config.new /etc/ssh/sshd_config
```

### Allow SSH through the remote computer’s firewall

Replace `192.0.2.20` with **your local computer’s IP address**. Keep `/32` so [this rule](https://firewalld.org/documentation/man-pages/firewalld.richlanguage.html) allows SSH from one address. It takes effect now and after a reboot. Existing rules still apply.

```
rule='rule family="ipv4" source address="192.0.2.20/32" service name="ssh" accept'
run0 firewall-cmd --zone=FedoraWorkstation --add-rich-rule="$rule" &&
  run0 firewall-cmd --permanent --zone=FedoraWorkstation --add-rich-rule="$rule"
```

## How do I copy my key and sign in?

Once you’ve [configured both computers](#how-do-i-enable-ssh-on-secureblue), use a temporary SSH server to copy your public key. The saved settings require a key from the start.

### Allow temporary password login

On the **remote computer**, [start the temporary server](https://man.openbsd.org/sshd.8#o). **For up to 10 minutes**, non-root accounts can sign in with a password. SSH allows six tries per connection.

```
run0 timeout 10m /usr/bin/sshd -4 -D -e \
  -o 'AuthenticationMethods=publickey password' \
  -o PasswordAuthentication=yes \
  -o MaxAuthTries=6
```

Leave this terminal open. If time runs out, repeat just this command.

### Copy your public key

On your **local computer**, run [`ssh-copy-id`](https://github.com/openssh/openssh-portable/blob/V_10_6_P1/contrib/ssh-copy-id.1) with your `.pub` file. These options allow password login for this command only.

**Only type `yes` if the fingerprint matches the remote computer’s host key.** Then enter the remote account’s password.

```
ssh-copy-id -i ~/.ssh/secureblue-demo.pub \
  -o PreferredAuthentications=password \
  -o PasswordAuthentication=yes demo
```

This adds your public key to `~/.ssh/authorized_keys` on the remote computer.

### Test the key from your local computer

Your saved settings use only your key. Enter the key’s passphrase if prompted.

```
ssh demo 'whoami && hostname'
```

Look for your username on the first line and the remote computer’s hostname on the second. In this example, you’ll see `demo` and `secureblue-demo`. If the test fails, check the [local settings](#configure-your-local-computer) before continuing.

### Enable key-only login on the remote computer

Press `Ctrl+C` in the terminal you left open on the **remote computer** to stop temporary password login.

Start the regular service now and at each boot. It allows one key attempt per connection.

```
run0 systemctl unmask sshd.service &&
  run0 systemctl enable --now sshd.service
```

Connect again from **your local computer**.

```
ssh demo
```

You should now be signed in to the remote computer. SSH may ask for your key’s passphrase.

You can also download the <a href="../assets/ssh/ssh_config" download="ssh_config">local host entry</a> and the <a href="../assets/ssh/sshd_config" download="sshd_config">remote server configuration</a>.

## How do I SSH into a user-session VM?

Your **local computer** is the host running the VM. The **remote computer** is the VM itself.

Shut down the VM. On the host, replace `lab` with your VM name. For a single user-mode adapter, [passt](https://libvirt.org/formatdomain.html#userspace-connection-using-passt) forwards port 2222 on the host’s loopback address to port 22 in the VM.

```
virt-xml --connect qemu:///session lab --edit \
  --network passt,portForward=127.0.0.1:2222:22 --confirm
```

Start the VM and follow the [SSH setup](#how-do-i-enable-ssh-on-secureblue) with two changes.

1. **On the host** · In the [local SSH settings](#configure-your-local-computer), set `HostName 127.0.0.1` and add `Port 2222` below it.
2. **In the VM** · In the [firewall rule](#allow-ssh-through-the-remote-computers-firewall), replace `192.0.2.20` with the gateway after `via` in `ip -4 route show default`. Keep `/32`. This is [passt’s default source address](https://passt.top/passt/tree/passt.1?id=a39d958#n1076).

To undo, shut down the VM. Run `virsh --connect qemu:///session edit lab` on the host and remove the `<portForward>` block for port `2222`.

## How do I turn SSH off and restore the original files?

### Stop SSH on the remote computer

If the temporary command is still running, press `Ctrl+C`. Run these commands directly on the remote computer to stop the regular service and block it from starting again.

```
run0 systemctl disable --now sshd.service
run0 systemctl mask sshd.service
```

Log out of existing sessions separately.

### Remove the firewall rule

Stay on the remote computer. Use the same IP address you allowed for your local computer.

```
rule='rule family="ipv4" source address="192.0.2.20/32" service name="ssh" accept'
run0 firewall-cmd --zone=FedoraWorkstation --remove-rich-rule="$rule"
run0 firewall-cmd --permanent --zone=FedoraWorkstation --remove-rich-rule="$rule"
```

### Restore the original settings

On the **remote computer**, restore `sshd_config`.

```
run0 cp -p /etc/ssh/sshd_config.bak.default /etc/ssh/sshd_config
```

On **your local computer**, open `vim ~/.ssh/config` and remove only the `Host demo` block you added.

The keys remain in place. To revoke access, remove just the public key you added to `~/.ssh/authorized_keys` on the remote computer. The example labels it `demo@secureblue-demo`.

---

LANBlue adapted GrapheneOS’s [ssh_config](https://github.com/GrapheneOS/infrastructure/blob/2c336d6c721302e07047800a3cab5896337202e8/etc/ssh/ssh_config) and [sshd_config](https://github.com/GrapheneOS/infrastructure/blob/2c336d6c721302e07047800a3cab5896337202e8/etc/ssh/sshd_config) © 2014–2026 GrapheneOS ([MIT license](../LICENSE.GrapheneOS.txt)). See the [secureblue firewall defaults](https://github.com/secureblue/secureblue/blob/7aeea6d15953680cae7a0146eed3df8a2bbb8867/files/system/etc/firewalld/zones/FedoraWorkstation.xml) and [OpenSSH server settings](https://github.com/openssh/openssh-portable/blob/V_10_6_P1/sshd_config.5).

<details class="llm-instructions" markdown="1">
<summary id="for-llm-use">For LLM use</summary>

```
Goal — ssh demo opens a key-only session as demo on secureblue-demo.
Local = SSH client. Remote = fresh secureblue desktop with direct console access.
Confirm the requested hosts, account and addresses. Substitute actual values.
If one side is inaccessible, give the user that side's next command.
Passwords and passphrases stay in the user's terminal. This replaces sshd_config
for all accounts. If sshd is already configured, inspect it before changing it.

Choose one connection path
LAN — ip -br -4 addr on both computers. Example client 192.0.2.20 (firewall
source), server 192.0.2.50 (HostName).
Local user-session VM — With the VM off and one user-mode adapter, check existing
forwards first. If missing, add a loopback forward on the host (replace lab).
virt-xml --connect qemu:///session lab --edit \
  --network passt,portForward=127.0.0.1:2222:22 --confirm
Start the VM. Use HostName 127.0.0.1 and Port 2222. With default passt, use the
guest's default gateway (ip -4 route show default) as the firewall source.

1. LOCAL — Reuse a matching dedicated pair or create one with a passphrase.
Never overwrite keys or copy the private key. Require MLDSA44-ED25519.

mkdir -p -m 700 ~/.ssh &&
ssh-keygen -t mldsa44-ed25519 \
  -f ~/.ssh/secureblue-demo \
  -C demo@secureblue-demo
ssh-keygen -lf ~/.ssh/secureblue-demo.pub

2. LOCAL — Add this entry before Host * in ~/.ssh/config. Preserve unrelated entries.
Check ssh -G demo for the intended user, server address and only this identity.

# secureblue-demo
Host demo
    HostName 192.0.2.50
    User demo
    IdentityFile ~/.ssh/secureblue-demo
    IdentitiesOnly yes
    PreferredAuthentications publickey
    ForwardAgent no
    ForwardX11 no
    ClearAllForwardings yes
    UpdateHostKeys no

    HostKeyAlgorithms ssh-mldsa44-ed25519
    PubkeyAcceptedAlgorithms ssh-mldsa44-ed25519
    KexAlgorithms mlkem768x25519-sha256
    Ciphers aes256-gcm@openssh.com
    MACs -*
    IPQoS cs2 cs0
    ServerAliveInterval 60
    ServerAliveCountMax 2
    TCPKeepAlive no

3. REMOTE — Generate the host key only if absent. Keep the SHA256 fingerprint.

run0 ssh-keygen -t mldsa44-ed25519 -N '' -f /etc/ssh/ssh_host_mldsa44_ed25519_key
run0 restorecon /etc/ssh/ssh_host_mldsa44_ed25519_key{,.pub}
run0 ssh-keygen -lf /etc/ssh/ssh_host_mldsa44_ed25519_key.pub

4. REMOTE — Preserve the original backup. Stop on any error.

run0 cp -p --update=none /etc/ssh/sshd_config /etc/ssh/sshd_config.bak.default

Write /etc/ssh/sshd_config.new as a single file with these contents.

# AllowUsers demo
PermitRootLogin no
AuthenticationMethods publickey
PubkeyAuthentication yes
AuthorizedKeysFile .ssh/authorized_keys
PasswordAuthentication no
KbdInteractiveAuthentication no
GSSAPIAuthentication no
DisableForwarding yes
MaxAuthTries 1
LoginGraceTime 60s

HostKey /etc/ssh/ssh_host_mldsa44_ed25519_key
HostKeyAlgorithms ssh-mldsa44-ed25519
PubkeyAcceptedAlgorithms ssh-mldsa44-ed25519
KexAlgorithms mlkem768x25519-sha256
Ciphers aes256-gcm@openssh.com
MACs -*

UsePAM yes
SyslogFacility AUTHPRIV
PrintMotd no
AcceptEnv COLORTERM
Subsystem sftp /usr/libexec/openssh/sftp-server
IPQoS cs2 cs0
TCPKeepAlive no
ClientAliveInterval 60
ClientAliveCountMax 2

Validate and install the file.

run0 chmod 600 /etc/ssh/sshd_config.new &&
  run0 /usr/bin/sshd -t -f /etc/ssh/sshd_config.new &&
  run0 mv -Z /etc/ssh/sshd_config.new /etc/ssh/sshd_config

5. REMOTE — Check the active firewall zone. Scope this rule to the client /32.
Only the foreground server permits passwords, for up to 10 minutes.
If the key is already authorized, omit password access and use the same
foreground command without its three -o options for the key test.

rule='rule family="ipv4" source address="192.0.2.20/32" service name="ssh" accept'
run0 firewall-cmd --zone=FedoraWorkstation --add-rich-rule="$rule" &&
  run0 firewall-cmd --permanent --zone=FedoraWorkstation --add-rich-rule="$rule"

run0 timeout 10m /usr/bin/sshd -4 -D -e \
  -o 'AuthenticationMethods=publickey password' \
  -o PasswordAuthentication=yes \
  -o MaxAuthTries=6

6. LOCAL — Match the host fingerprint against the remote console before accepting.
Abort on mismatch. Skip ssh-copy-id if the key is already authorized.

ssh-copy-id -i ~/.ssh/secureblue-demo.pub \
  -o PreferredAuthentications=password \
  -o PasswordAuthentication=yes demo

ssh demo 'whoami && hostname'

7. REMOTE — Stop the temporary server with Ctrl+C even if setup fails.
Enable the regular service only if the account and hostname match the target.

run0 systemctl unmask sshd.service &&
  run0 systemctl enable --now sshd.service

8. LOCAL — Repeat ssh demo 'whoami && hostname' against the regular service.
Report the observed account and host, or the failed step. Never claim an
untested connection works. Leave temporary password access off.
```

</details>
