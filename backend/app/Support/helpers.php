<?php

/**
 * Caba Business - Global Helper Functions
 */

if (!function_exists('format_currency')) {
    /**
     * Format a currency amount according to the workspace/currency settings.
     *
     * @param  float|int  $amount
     * @param  array  $currency
     * @return string
     */
    function format_currency($amount, $currency = null)
    {
        if ($currency === null) {
            $currency = [
                'symbol' => 'DA',
                'symbol_position' => 'after',
                'decimal_places' => 2,
                'thousands_separator' => ' ',
                'decimal_separator' => ',',
            ];
        }

        $sign = $amount < 0 ? '-' : '';
        $absAmount = abs($amount);

        $integerPart = floor($absAmount);
        $decimalPart = round(($absAmount - $integerPart) * pow(10, $currency['decimal_places']));

        $formattedInteger = number_format($integerPart, 0, '', $currency['thousands_separator']);
        $formattedDecimal = str_pad($decimalPart, $currency['decimal_places'], '0', STR_PAD_LEFT);

        $formatted = $formattedInteger . $currency['decimal_separator'] . $formattedDecimal;

        if ($currency['symbol_position'] === 'before') {
            return $sign . $currency['symbol'] . $formatted;
        }

        return $sign . $formatted . ' ' . $currency['symbol'];
    }
}

if (!function_exists('format_number')) {
    /**
     * Format a number with locale-specific separators.
     *
     * @param  float|int  $value
     * @param  array  $options
     * @return string
     */
    function format_number($value, $options = [])
    {
        $decimals = $options['decimals'] ?? 2;
        $thousandsSep = $options['thousands_separator'] ?? ' ';
        $decimalSep = $options['decimal_separator'] ?? ',';

        $formatted = number_format($value, $decimals, $decimalSep, $thousandsSep);

        return $formatted;
    }
}

if (!function_exists('format_percent')) {
    /**
     * Format a percentage value.
     *
     * @param  float  $value
     * @param  int  $decimals
     * @return string
     */
    function format_percent($value, $decimals = 2)
    {
        return format_number($value, ['decimals' => $decimals]) . '%';
    }
}

if (!function_exists('format_date')) {
    /**
     * Format a date according to locale.
     *
     * @param  string|DateTime  $date
     * @param  string  $format
     * @param  string  $locale
     * @return string
     */
    function format_date($date, $format = 'dd/MM/yyyy', $locale = 'fr')
    {
        if ($date instanceof \DateTime) {
            $dt = $date;
        } else {
            $dt = \DateTime::createFromFormat('Y-m-d H:i:s', $date);
            if (!$dt) {
                $dt = new \DateTime($date);
            }
        }

        if (!$dt) {
            return '-';
        }

        $formatter = new \IntlDateFormatter(
            $locale,
            \IntlDateFormatter::SHORT,
            \IntlDateFormatter::NONE,
            null,
            null,
            $format
        );

        return $formatter->format($dt);
    }
}

if (!function_exists('format_relative_time')) {
    /**
     * Format a relative time (e.g., "il y a 2 heures").
     *
     * @param  string|DateTime  $date
     * @param  string  $locale
     * @return string
     */
    function format_relative_time($date, $locale = 'fr')
    {
        $dt = $date instanceof \DateTime ? $date : new \DateTime($date);
        $now = new \DateTime();
        $diff = $now->getTimestamp() - $dt->getTimestamp();

        $locales = [
            'fr' => [
                'justNow' => 'à l\'instant',
                'seconds' => 'il y a %ds',
                'minutes' => 'il y a %dmin',
                'hours' => 'il y a %dh',
                'days' => 'il y a %dj',
                'months' => 'il y a %d mois',
                'years' => 'il y a %d an',
            ],
            'ar' => [
                'justNow' => 'الآن',
                'seconds' => 'منذ %d ثانية',
                'minutes' => 'منذ %d دقيقة',
                'hours' => 'منذ %d ساعة',
                'days' => 'منذ %d يوم',
                'months' => 'منذ %d شهر',
                'years' => 'منذ %d سنة',
            ],
            'en' => [
                'justNow' => 'just now',
                'seconds' => '%ds ago',
                'minutes' => '%dmin ago',
                'hours' => '%dh ago',
                'days' => '%dd ago',
                'months' => '%d months ago',
                'years' => '%d years ago',
            ],
        ];

        $t = $locales[$locale] ?? $locales['fr'];

        if ($diff < 30) return $t['justNow'];
        if ($diff < 60) return sprintf($t['seconds'], $diff);
        if ($diff < 3600) return sprintf($t['minutes'], floor($diff / 60));
        if ($diff < 86400) return sprintf($t['hours'], floor($diff / 3600));
        if ($diff < 2592000) return sprintf($t['days'], floor($diff / 86400));
        if ($diff < 31536000) return sprintf($t['months'], floor($diff / 2592000));
        return sprintf($t['years'], floor($diff / 31536000));
    }
}

if (!function_exists('format_file_size')) {
    /**
     * Format file size in human readable format.
     *
     * @param  int  $bytes
     * @return string
     */
    function format_file_size($bytes)
    {
        if ($bytes === 0) return '0 B';

        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $i = floor(log($bytes) / log(1024));

        return round($bytes / pow(1024, $i), 2) . ' ' . $units[$i];
    }
}

if (!function_exists('generate_id')) {
    /**
     * Generate a random ID.
     *
     * @return string
     */
    function generate_id()
    {
        return bin2hex(random_bytes(16));
    }
}

if (!function_exists('get_initials')) {
    /**
     * Get initials from a name.
     *
     * @param  string|null  $firstName
     * @param  string|null  $lastName
     * @return string
     */
    function get_initials($firstName = null, $lastName = null)
    {
        $first = $firstName ? mb_substr($firstName, 0, 1) : '';
        $last = $lastName ? mb_substr($lastName, 0, 1) : '';

        return mb_strtoupper($first . $last);
    }
}

if (!function_exists('slugify')) {
    /**
     * Generate a slug from a string.
     *
     * @param  string  $text
     * @return string
     */
    function slugify($text)
    {
        $text = mb_strtolower($text);
        $text = trim($text);
        $text = preg_replace('/[^\p{L}\p{N}\s-]/u', '', $text);
        $text = preg_replace('/[\s_-]+/', '-', $text);
        $text = trim($text, '-');

        return $text;
    }
}

if (!function_exists('format_duration')) {
    /**
     * Format duration in human readable format.
     *
     * @param  int  $seconds
     * @return string
     */
    function format_duration($seconds)
    {
        if ($seconds < 60) return $seconds . 's';
        if ($seconds < 3600) return floor($seconds / 60) . 'min ' . ($seconds % 60) . 's';
        if ($seconds < 86400) return floor($seconds / 3600) . 'h ' . floor(($seconds % 3600) / 60) . 'min';
        return floor($seconds / 86400) . 'j ' . floor(($seconds % 86400) / 3600) . 'h';
    }
}

if (!function_exists('deep_clone')) {
    /**
     * Deep clone an object.
     *
     * @param  mixed  $obj
     * @return mixed
     */
    function deep_clone($obj)
    {
        return unserialize(serialize($obj));
    }
}

if (!function_exists('get_error_message')) {
    /**
     * Get error message from API error.
     *
     * @param  mixed  $error
     * @return string
     */
    function get_error_message($error)
    {
        if ($error === null) {
            return 'Une erreur inattendue s\'est produite';
        }

        if (is_object($error) && method_exists($error, 'getMessage') && $error->getMessage() !== null) {
            return $error->getMessage();
        }

        if (is_array($error) && isset($error['message'])) {
            return $error['message'];
        }

        if (is_object($error) && method_exists($error, 'getMessage')) {
            return $error->getMessage();
        }

        return (string) $error;
    }
}

if (!function_exists('get_validation_errors')) {
    /**
     * Get validation errors from API error.
     *
     * @param  mixed  $error
     * @return array
     */
    function get_validation_errors($error)
    {
        if ($error === null) {
            return [];
        }

        if (is_array($error) && isset($error['details'])) {
            return $error['details'];
        }

        if (is_object($error) && method_exists($error, 'getDetails')) {
            return $error->getDetails();
        }

        return [];
    }
}

if (!function_exists('is_network_error')) {
    /**
     * Check if error is network error.
     *
     * @param  mixed  $error
     * @return bool
     */
    function is_network_error($error)
    {
        if ($error === null) return false;

        $message = get_error_message($error);

        return strpos($message, 'Network Error') !== false
            || strpos($message, 'Connection refused') !== false
            || strpos($message, 'timeout') !== false;
    }
}

if (!function_exists('is_timeout_error')) {
    /**
     * Check if error is timeout.
     *
     * @param  mixed  $error
     * @return bool
     */
    function is_timeout_error($error)
    {
        if ($error === null) return false;

        $message = get_error_message($error);

        return strpos($message, 'timeout') !== false
            || strpos($message, 'timed out') !== false;
    }
}

if (!function_exists('parse_query_string')) {
    /**
     * Parse query string to object.
     *
     * @param  string  $queryString
     * @return array
     */
    function parse_query_string($queryString)
    {
        $params = [];
        parse_str($queryString, $params);
        return $params;
    }
}

if (!function_exists('build_query_string')) {
    /**
     * Build query string from object.
     *
     * @param  array  $params
     * @return string
     */
    function build_query_string($params)
    {
        $searchParams = [];
        foreach ($params as $key => $value) {
            if ($value !== null && $value !== '' && $value !== []) {
                if (is_array($value)) {
                    foreach ($value as $v) {
                        $searchParams[] = $key . '[]=' . urlencode($v);
                    }
                } else {
                    $searchParams[] = $key . '=' . urlencode($value);
                }
            }
        }
        return implode('&', $searchParams);
    }
}

if (!function_exists('sleep_ms')) {
    /**
     * Sleep for specified milliseconds.
     *
     * @param  int  $ms
     * @return void
     */
    function sleep_ms($ms)
    {
        usleep($ms * 1000);
    }
}

if (!function_exists('retry_async')) {
    /**
     * Retry function with exponential backoff.
     *
     * @param  callable  $fn
     * @param  int  $retries
     * @param  int  $delay
     * @return mixed
     */
    function retry_async($fn, $retries = 3, $delay = 1000)
    {
        try {
            return $fn();
        } catch (\Throwable $e) {
            if ($retries <= 0) throw $e;
            sleep_ms($delay);
            return retry_async($fn, $retries - 1, $delay * 2);
        }
    }
}