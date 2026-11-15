from plyer import notification


def send_alert(title, message):
    try:
        notification.notify(
            title=title,
            message=message,
            app_name="File Integrity Monitor",
            timeout=5
        )
    except Exception as e:
        print(f"Notification error: {e}")