
import pygame
from pathlib import Path

# Alarm audio files
CROP_ALARM = Path(
    "C:/Users/vaivs/Downloads/flutie8211-high-pitch-alarm-buzzer-464349.mp3"
)

LIFE_ALARM = Path(
    "C:/Users/vaivs/Downloads/freesound_community-siren-alarm-96503.mp3"
)

alarm_preference = "both"
AUDIO_AVAILABLE = False

crop_channel = None
life_channel = None

crop_sound = None
life_sound = None

# Initialize audio safely
try:
    pygame.mixer.init()
    pygame.mixer.set_num_channels(2)

    if CROP_ALARM.exists() and LIFE_ALARM.exists():

        crop_sound = pygame.mixer.Sound(str(CROP_ALARM))
        life_sound = pygame.mixer.Sound(str(LIFE_ALARM))

        crop_channel = pygame.mixer.Channel(0)
        life_channel = pygame.mixer.Channel(1)

        AUDIO_AVAILABLE = True

    else:
        print("Alarm audio files not found.")

except (pygame.error, OSError) as e:
    print("Audio unavailable:", e)


def set_alarm_preference(preference):
    global alarm_preference

    if preference not in ["life", "crop", "both"]:
        return False

    alarm_preference = preference

    if AUDIO_AVAILABLE:

        if preference == "life":
            crop_channel.stop()

        elif preference == "crop":
            life_channel.stop()

    print("Alarm preference updated:", preference)
    return True


def trigger_alarm(risk):

    if not AUDIO_AVAILABLE:
        print("Audio unavailable. Alarm skipped.")
        return

    crop = risk["crop_risk"]
    life = risk["life_risk"]

    if alarm_preference in ["crop", "both"]:

        if crop >= 50 and not crop_channel.get_busy():
            crop_channel.play(crop_sound, loops=-1)
            print("CROP PROTECTION ALARM ACTIVE")
    else:
        crop_channel.stop()

    if alarm_preference in ["life", "both"]:

        if life >= 50 and not life_channel.get_busy():
            life_channel.play(life_sound, loops=-1)
            print("LIFE SAFETY ALARM ACTIVE")
    else:
        life_channel.stop()


def stop_alarm():

    if AUDIO_AVAILABLE:
        crop_channel.stop()
        life_channel.stop()

    print("All alarms stopped.")
