# Virtual machines

## What does secureblue enable by default?

| Setting | On a fresh desktop install |
| --- | --- |
| VM tools | [Virtual Machine Manager, QEMU and libvirt](../faq/index.html#libvirt) are installed. |
| User session | Runs VMs under your account. Add the connection once. |
| System session | The [system services](https://github.com/secureblue/secureblue/blob/7aeea6d15953680cae7a0146eed3df8a2bbb8867/files/system/usr/lib/systemd/system-preset/35-secureblue-libvirt-daemons.preset#L1-L5) are disabled. |

## How do I add the QEMU/KVM user session?

On first launch, Virtual Machine Manager may [try the system session automatically](https://github.com/virt-manager/virt-manager/blob/v5.1.0/virtManager/engine.py#L117-L154). That can cause a connection error mentioning `qemu:///system` or `virtqemud-sock`.

Choose one method to open the user session at startup instead. Use the graphical steps to keep other automatic connections.

### From the terminal

Quit Virtual Machine Manager. Run both commands as your regular user. The user session becomes the **only connection that opens automatically**. Other saved connections stay in the list.

```
gsettings set org.virt-manager.virt-manager.connections autoconnect "['qemu:///session']"
virt-manager --connect qemu:///session
```

### In Virtual Machine Manager

1. If **QEMU/KVM** is listed, select it. Open **Edit → Connection Details → Overview** and clear **Autoconnect**.
2. If **QEMU/KVM user session** is already listed, check **Autoconnect** in its connection details. Otherwise, open **File → Add Connection**, choose **QEMU/KVM user session** under **Hypervisor**, leave **Autoconnect** checked and click **Connect**.

### Check the connection

After either method, reopen Virtual Machine Manager. **QEMU/KVM user session** should connect automatically without the error.

### Change what opens at startup

Select a connection and open **Edit → Connection Details → Overview**. Clear **Autoconnect** to stop opening it at startup. Check it again for each connection you want to restore.

## How do I reduce a VM’s attack surface?

Every virtual device gives the guest another way to interact with the host. Remove only features you don’t use. **Keep the display and tablet for a desktop VM. Keep the TPM if it unlocks the disk.**

### Remove unused devices

1. Shut down the VM and open **Show virtual hardware details**. For a new VM, check **Customize configuration before install** on the last screen.
2. Select each unused **USB Redirector** and click **Remove**. Do the same for **Sound** if you don’t need audio.
3. Leave **3D acceleration** off under **Video Virtio** and **OpenGL** off under **Display Spice**.

### Check the VM and restore a device

Start the VM and try the apps you use. If you need a device back, shut down the VM and select **Add Hardware** in the hardware details. To restore graphics acceleration, return **OpenGL** and **3D acceleration** to their previous settings.

These steps adapt [Stripping libvirt machines for security](https://divested.dev/pages/blog-2026-08-27-stripped_machines) by Tavi of Divested Computing. This shortened desktop checklist is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Can I reuse these settings for new VMs?

Reuse this [virt-install](https://github.com/virt-manager/virt-manager/blob/v5.1.0/man/virt-install.rst) command for each new VM. It creates a **secureblue Silverblue** VM named `lab` with a 40 GiB disk, 4 GiB of RAM and two virtual CPUs. It leaves Virtual Machine Manager’s defaults unchanged.

### Create a VM from the terminal

[Download and verify the secureblue ISO](https://secureblue.dev/install) for GNOME without NVIDIA drivers. Replace the filename after `--cdrom` with yours. Give each new VM a different `--name`.

```
virt-install \
  --connect qemu:///session \
  --name lab \
  --memory 4096 \
  --vcpus 2 \
  --boot uefi \
  --disk size=40 \
  --osinfo silverblue-unknown \
  --cdrom "$HOME/Downloads/secureblue-silverblue-main-hardened-20261107.iso" \
  --network passt \
  --graphics spice,listen=none,gl.enable=no \
  --video virtio,model.acceleration.accel3d=no \
  --sound none \
  --redirdev none
```

The `silverblue-unknown` profile supplies Fedora Silverblue hardware defaults when the local OS database doesn’t recognize the secureblue ISO.

### Check the new VM

Look for `lab` under **QEMU/KVM user session**. The secureblue installer should open. In **Show virtual hardware details**, check that **Sound** and **USB Redirector** are absent and **3D acceleration** is off.

## How do I use a serial console?

For a local Linux VM, you can sign in from the host without networking or [SSH](ssh.md). Keep the graphical console until you’ve tested the serial login. You may still need the display for a disk unlock prompt.

### Enable serial login in the VM

Run `ls /dev/ttyS0` inside the VM. Continue only if it prints `/dev/ttyS0`. On secureblue, start a login prompt there now and at each boot.

```
run0 systemctl enable --now serial-getty@ttyS0.service
```

### Connect from the host

On the computer running the VM, replace `lab` with the VM’s name.

```
virsh --connect qemu:///session console lab
```

Press `Enter`. You should see a login prompt. Sign in with your VM account. When finished, log out and press `Ctrl+]` to leave the [console](https://libvirt.org/manpages/virsh.html#console).

### Turn off serial login

Run this in the VM’s graphical terminal to remove the login prompt now and at future boots.

```
run0 systemctl disable --now serial-getty@ttyS0.service
```

---

LANBlue adapted the user session instructions from the [secureblue VM FAQ](https://secureblue.dev/faq#libvirt) by The Secureblue Authors under [Apache 2.0](../../LICENSE.txt) and added the [virt-manager](https://github.com/virt-manager/virt-manager/blob/v5.1.0/man/virt-manager.rst) and [gsettings](https://github.com/GNOME/glib/blob/2.90.2/docs/reference/gio/gsettings.rst) commands. Virtual Machine Manager stores [saved connections and Autoconnect separately](https://github.com/virt-manager/virt-manager/blob/v5.1.0/data/org.virt-manager.virt-manager.gschema.xml#L97-L110).

<details class="llm-instructions" markdown="1">
<summary id="for-llm-use">For LLM use</summary>

```
secureblue desktop · virt-manager 5.1.0 · libvirt 12.6.0
Pick only the requested task. Run host commands as the desktop user.
Confirm the target VM and URI. System and user sessions have separate VM lists.

Startup error or user session
On first launch virt-manager can select qemu:///system and enable Autoconnect.
secureblue disables the system services. A missing virtqemud-sock is consistent
with this default. Leave system services and group membership unchanged.

Quit virt-manager. Record the current Autoconnect list for recovery.
gsettings get org.virt-manager.virt-manager.connections autoconnect

Only replace the entire list on a fresh profile or if the user wants session-only
startup. Otherwise preserve unrelated entries, remove qemu:///system and add
qemu:///session. Leave the saved uris key alone.

Session-only example
gsettings set org.virt-manager.virt-manager.connections autoconnect "['qemu:///session']"
virt-manager --connect qemu:///session

--connect opens and saves the session but does not ensure Autoconnect.
Verify a normal relaunch connects the user session without retrying the
system connection. Undo by restoring the original Autoconnect list.

Reduce devices on an existing VM
With the VM shut down, record the original settings. Remove unused USB
redirectors and sound only if unneeded. Disable SPICE OpenGL and virtio 3D.
Preserve the desktop display, tablet and any TPM used for disk unlock.
Verify guest startup and required apps. Restore needed devices or settings.

Create a new secureblue Silverblue VM
Use a unique name and a verified GNOME ISO. Substitute the actual path.
This creates a new disk. For an XML preview only, add --dry-run --print-xml.

virt-install \
  --connect qemu:///session \
  --name lab \
  --memory 4096 \
  --vcpus 2 \
  --boot uefi \
  --disk size=40 \
  --osinfo silverblue-unknown \
  --cdrom "$HOME/Downloads/secureblue-silverblue-main-hardened-20261107.iso" \
  --network passt \
  --graphics spice,listen=none,gl.enable=no \
  --video virtio,model.acceleration.accel3d=no \
  --sound none \
  --redirdev none

Verify the installer opens under qemu:///session with the requested devices.

Serial login to a running Linux VM
Keep graphical access. Confirm /dev/ttyS0 exists in the guest.
Guest — run0 systemctl enable --now serial-getty@ttyS0.service
Host — virsh --connect qemu:///session console lab
Substitute the actual VM name. Press Enter, verify guest login, log out,
then press Ctrl+] to detach. To undo, use the guest graphical terminal.
run0 systemctl disable --now serial-getty@ttyS0.service
```

</details>
