def calculate_average(numbers):
    total = 0
    for num in numbers:
        total += num
    return total / len(numbers)  # bug: ZeroDivisionError on empty list


def get_user_name(user):
    return user["name"].upper()  # bug: TypeError when user is None
